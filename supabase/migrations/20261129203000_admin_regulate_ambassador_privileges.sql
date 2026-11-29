-- ============================================================================
-- Migration: Admin Regulation Controls for Campus Ambassador & Student
--            Referrer Tiers, Boosts, Store Credit & Checkout Perks
-- ============================================================================

-- 1. ADD ADMIN REGULATION COLUMNS TO SYSTEM_SETTINGS
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS referral_silver_min_orders INT NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS referral_silver_boost NUMERIC(10,2) NOT NULL DEFAULT 5.00,
  ADD COLUMN IF NOT EXISTS referral_gold_min_orders INT NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS referral_gold_boost NUMERIC(10,2) NOT NULL DEFAULT 10.00,
  ADD COLUMN IF NOT EXISTS referral_free_addon_min_orders INT NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS referral_free_delivery_min_orders INT NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS referral_enable_store_credit BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS referral_enable_free_addon BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS referral_enable_vip_free_delivery BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS referral_enable_leaderboard BOOLEAN NOT NULL DEFAULT true;

-- 2. UPDATE get_effective_commission_rate TO READ ADMIN-CONFIGURED TIER THRESHOLDS & BOOSTS
CREATE OR REPLACE FUNCTION public.get_effective_commission_rate(p_base_rate NUMERIC, p_confirmed_orders INT)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_base NUMERIC := COALESCE(p_base_rate, 0);
  v_orders INT := COALESCE(p_confirmed_orders, 0);
  v_silver_orders INT := 15;
  v_silver_boost NUMERIC := 5.00;
  v_gold_orders INT := 30;
  v_gold_boost NUMERIC := 10.00;
BEGIN
  IF v_base <= 0 THEN
    RETURN 0;
  END IF;

  SELECT
    COALESCE(referral_silver_min_orders, 15),
    COALESCE(referral_silver_boost, 5.00),
    COALESCE(referral_gold_min_orders, 30),
    COALESCE(referral_gold_boost, 10.00)
  INTO v_silver_orders, v_silver_boost, v_gold_orders, v_gold_boost
  FROM public.system_settings
  WHERE id = 1;

  IF v_gold_orders > 0 AND v_orders >= v_gold_orders THEN
    RETURN v_base + COALESCE(v_gold_boost, 0);
  ELSIF v_silver_orders > 0 AND v_orders >= v_silver_orders THEN
    RETURN v_base + COALESCE(v_silver_boost, 0);
  ELSE
    RETURN v_base;
  END IF;
END;
$$;

-- 3. ENFORCE referral_enable_store_credit IN convert_commission_to_store_credit
CREATE OR REPLACE FUNCTION public.convert_commission_to_store_credit(p_amount NUMERIC DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_code TEXT;
  v_promo RECORD;
  v_confirmed_orders INT := 0;
  v_effective_rate NUMERIC := 0;
  v_total_earned NUMERIC := 0;
  v_unpaid NUMERIC := 0;
  v_convert_amount NUMERIC := 0;
  v_redemption_ratio INT := 100;
  v_enable_store_credit BOOLEAN := true;
  v_points_to_credit INT := 0;
  v_current_balance INT := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT
    COALESCE(NULLIF(loyalty_redemption_ratio, 0), 100),
    COALESCE(referral_enable_store_credit, true)
  INTO v_redemption_ratio, v_enable_store_credit
  FROM public.system_settings
  WHERE id = 1;

  IF NOT COALESCE(v_enable_store_credit, true) THEN
    RAISE EXCEPTION 'Store credit conversion is currently paused by the administrator.';
  END IF;

  v_redemption_ratio := COALESCE(NULLIF(v_redemption_ratio, 0), 100);

  SELECT referral_code INTO v_code
  FROM public.profiles
  WHERE id = v_user_id;

  IF v_code IS NULL OR trim(v_code) = '' THEN
    SELECT referral_code INTO v_code
    FROM public.referrals
    WHERE referrer_id = v_user_id
    ORDER BY created_at ASC
    LIMIT 1;
  END IF;

  IF v_code IS NULL OR trim(v_code) = '' THEN
    RAISE EXCEPTION 'No referral or ambassador code found on your account.';
  END IF;

  v_code := upper(trim(v_code));

  SELECT * INTO v_promo
  FROM public.promo_codes
  WHERE upper(code) = v_code
  FOR UPDATE;

  IF v_promo.id IS NULL THEN
    RAISE EXCEPTION 'Referral promo record not found.';
  END IF;

  v_confirmed_orders := public.get_confirmed_order_count_for_code(v_code);
  v_effective_rate := public.get_effective_commission_rate(v_promo.commission_per_order, v_confirmed_orders);
  v_total_earned := v_confirmed_orders * v_effective_rate;
  v_unpaid := GREATEST(0, v_total_earned - COALESCE(v_promo.commission_paid, 0));

  IF v_unpaid <= 0 THEN
    RAISE EXCEPTION 'You have no unpaid commission available to convert right now.';
  END IF;

  v_convert_amount := COALESCE(p_amount, v_unpaid);
  IF v_convert_amount <= 0 OR v_convert_amount > v_unpaid THEN
    v_convert_amount := v_unpaid;
  END IF;

  v_points_to_credit := round(v_convert_amount * v_redemption_ratio)::INT;

  UPDATE public.promo_codes
  SET
    commission_paid = COALESCE(commission_paid, 0) + v_convert_amount,
    store_credit_converted = COALESCE(store_credit_converted, 0) + v_convert_amount,
    payout_requested = CASE
      WHEN (v_unpaid - v_convert_amount) <= 0 THEN false
      ELSE payout_requested
    END
  WHERE id = v_promo.id;

  SELECT balance INTO v_current_balance
  FROM public.loyalty_points
  WHERE student_id = v_user_id
  ORDER BY created_at DESC
  LIMIT 1;

  v_current_balance := COALESCE(v_current_balance, 0) + v_points_to_credit;

  INSERT INTO public.loyalty_points (
    student_id,
    points,
    balance,
    type,
    reference
  ) VALUES (
    v_user_id,
    v_points_to_credit,
    v_current_balance,
    'bonus',
    'Commission Store Credit (GH₵ ' || to_char(v_convert_amount, 'FM999990.00') || ')'
  );

  RETURN jsonb_build_object(
    'success', true,
    'converted_amount', v_convert_amount,
    'points_added', v_points_to_credit,
    'new_points_balance', v_current_balance
  );
END;
$$;

-- 4. UPDATE LEADERBOARD RPC TO USE ADMIN-CONFIGURED SILVER/GOLD THRESHOLDS
CREATE OR REPLACE FUNCTION public.get_campus_ambassador_leaderboard()
RETURNS TABLE (
  rank_num INT,
  code TEXT,
  display_name TEXT,
  hall TEXT,
  is_official_ambassador BOOLEAN,
  confirmed_orders INT,
  tier TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_silver_orders INT := 15;
  v_gold_orders INT := 30;
BEGIN
  SELECT
    COALESCE(referral_silver_min_orders, 15),
    COALESCE(referral_gold_min_orders, 30)
  INTO v_silver_orders, v_gold_orders
  FROM public.system_settings
  WHERE id = 1;

  RETURN QUERY
  WITH order_counts AS (
    SELECT
      upper(trim(o.promo_code)) AS p_code,
      COUNT(*)::INT AS cnt
    FROM (
      SELECT promo_code FROM public.orders
      WHERE promo_code IS NOT NULL AND trim(promo_code) != '' AND status NOT IN ('pending', 'cancelled')
      UNION ALL
      SELECT promo_code FROM public.guest_orders
      WHERE promo_code IS NOT NULL AND trim(promo_code) != '' AND status NOT IN ('pending', 'cancelled')
    ) o
    GROUP BY upper(trim(o.promo_code))
  ),
  ranked AS (
    SELECT
      pc.code AS promo_code,
      COALESCE(
        NULLIF(trim(regexp_replace(COALESCE(pc.ambassador_name, ''), '\s*\([^)]*\)\s*$', '')), ''),
        'Campus Rep'
      ) AS rep_name,
      COALESCE(
        NULLIF(trim(pc.ambassador_hall), ''),
        substring(pc.ambassador_name from '\(([^)]+)\)')
      ) AS rep_hall,
      COALESCE(pc.is_official_ambassador, false) AS is_amb,
      COALESCE(oc.cnt, 0)::INT AS orders_cnt
    FROM public.promo_codes pc
    LEFT JOIN order_counts oc ON oc.p_code = upper(trim(pc.code))
    WHERE pc.is_active = true
      AND (
        pc.is_official_ambassador = true
        OR COALESCE(pc.commission_per_order, 0) > 0
        OR pc.ambassador_name IS NOT NULL
      )
  )
  SELECT
    ROW_NUMBER() OVER (ORDER BY r.orders_cnt DESC, r.is_amb DESC, r.promo_code ASC)::INT AS rank_num,
    r.promo_code AS code,
    r.rep_name AS display_name,
    COALESCE(r.rep_hall, CASE WHEN r.is_amb THEN 'Main Campus' ELSE 'Student Referrer' END) AS hall,
    r.is_amb AS is_official_ambassador,
    r.orders_cnt AS confirmed_orders,
    CASE
      WHEN v_gold_orders > 0 AND r.orders_cnt >= v_gold_orders THEN 'Gold'
      WHEN v_silver_orders > 0 AND r.orders_cnt >= v_silver_orders THEN 'Silver'
      ELSE 'Bronze'
    END AS tier
  FROM ranked r
  ORDER BY r.orders_cnt DESC, r.is_amb DESC, r.promo_code ASC
  LIMIT 10;
END;
$$;

NOTIFY pgrst, 'reload schema';

