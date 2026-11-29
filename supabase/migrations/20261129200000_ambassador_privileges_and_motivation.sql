-- ============================================================================
-- Migration: Campus Ambassador & Student Referrer Privileges, Store Credit
--            Conversion, Payout Requests, Tier Boosts & Campus Leaderboard
-- ============================================================================

-- 1. EXTEND PROMO_CODES WITH AMBASSADOR PRIVILEGES & PAYOUT WORKFLOW COLUMNS
ALTER TABLE public.promo_codes
  ADD COLUMN IF NOT EXISTS is_official_ambassador BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ambassador_hall TEXT,
  ADD COLUMN IF NOT EXISTS payout_requested BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS payout_requested_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS store_credit_converted NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS claimed_milestones JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Backfill is_official_ambassador for existing codes whose description starts with Campus Ambassador
UPDATE public.promo_codes
SET is_official_ambassador = true
WHERE description ILIKE 'Campus Ambassador%';

-- 2. HELPER: COUNT CONFIRMED REFERRED ORDERS FOR A PROMO / REFERRAL CODE
CREATE OR REPLACE FUNCTION public.get_confirmed_order_count_for_code(p_code TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean TEXT := upper(trim(COALESCE(p_code, '')));
  v_reg_count INT := 0;
  v_guest_count INT := 0;
BEGIN
  IF v_clean = '' THEN
    RETURN 0;
  END IF;

  SELECT COUNT(*)::INT INTO v_reg_count
  FROM public.orders
  WHERE upper(trim(promo_code)) = v_clean
    AND status NOT IN ('pending', 'cancelled');

  SELECT COUNT(*)::INT INTO v_guest_count
  FROM public.guest_orders
  WHERE upper(trim(promo_code)) = v_clean
    AND status NOT IN ('pending', 'cancelled');

  RETURN COALESCE(v_reg_count, 0) + COALESCE(v_guest_count, 0);
END;
$$;

-- 3. HELPER: CALCULATE TOTAL EARNED COMMISSION INCLUDING TIER BONUS
--    Bronze (0-14 orders): Base rate
--    Silver (15-29 orders): Base rate + GH₵ 5/order boost
--    Gold (30+ orders): Base rate + GH₵ 10/order boost
CREATE OR REPLACE FUNCTION public.get_effective_commission_rate(p_base_rate NUMERIC, p_confirmed_orders INT)
RETURNS NUMERIC
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_base NUMERIC := COALESCE(p_base_rate, 0);
  v_orders INT := COALESCE(p_confirmed_orders, 0);
BEGIN
  IF v_base <= 0 THEN
    RETURN 0;
  END IF;

  IF v_orders >= 30 THEN
    RETURN v_base + 10.00;
  ELSIF v_orders >= 15 THEN
    RETURN v_base + 5.00;
  ELSE
    RETURN v_base;
  END IF;
END;
$$;

-- 4. RPC: REQUEST FRIDAY MOMO PAYOUT
CREATE OR REPLACE FUNCTION public.request_referral_payout(p_momo_phone TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_code TEXT;
  v_phone TEXT := trim(COALESCE(p_momo_phone, ''));
  v_promo RECORD;
  v_min_payout NUMERIC := 100.00;
  v_confirmed_orders INT := 0;
  v_effective_rate NUMERIC := 0;
  v_total_earned NUMERIC := 0;
  v_unpaid NUMERIC := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF length(v_phone) < 9 THEN
    RAISE EXCEPTION 'Please enter a valid Mobile Money phone number.';
  END IF;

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

  SELECT COALESCE(referral_min_payout_amount, 100.00)
  INTO v_min_payout
  FROM public.system_settings
  WHERE id = 1;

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

  IF v_unpaid < v_min_payout THEN
    RAISE EXCEPTION 'You need GH₵ % more to reach the GH₵ % minimum MoMo payout threshold (or convert to store credit now with no minimum!).',
      to_char(v_min_payout - v_unpaid, 'FM999990.00'),
      to_char(v_min_payout, 'FM999990.00');
  END IF;

  UPDATE public.promo_codes
  SET
    ambassador_phone = v_phone,
    payout_requested = true,
    payout_requested_at = now()
  WHERE id = v_promo.id;

  UPDATE public.profiles
  SET phone = v_phone
  WHERE id = v_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'code', v_code,
    'amount_requested', v_unpaid,
    'phone', v_phone
  );
END;
$$;

-- 5. RPC: CONVERT UNPAID COMMISSION TO STORE CREDIT (LOYALTY POINTS) WITH ZERO THRESHOLD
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
  v_points_to_credit INT := 0;
  v_current_balance INT := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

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

  SELECT COALESCE(NULLIF(loyalty_redemption_ratio, 0), 100)
  INTO v_redemption_ratio
  FROM public.system_settings
  WHERE id = 1;

  v_redemption_ratio := COALESCE(NULLIF(v_redemption_ratio, 0), 100);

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

  -- Mark converted amount as paid out via store credit
  UPDATE public.promo_codes
  SET
    commission_paid = COALESCE(commission_paid, 0) + v_convert_amount,
    store_credit_converted = COALESCE(store_credit_converted, 0) + v_convert_amount,
    payout_requested = CASE
      WHEN (v_unpaid - v_convert_amount) <= 0 THEN false
      ELSE payout_requested
    END
  WHERE id = v_promo.id;

  -- Add points to student's loyalty_points balance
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

-- 6. RPC: CLAIM MILESTONE PERK (E.G. 3-ORDER FREE ADD-ON PACK AT CHECKOUT)
CREATE OR REPLACE FUNCTION public.claim_referral_milestone(p_milestone_key TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_code TEXT;
  v_current JSONB;
BEGIN
  IF v_user_id IS NULL OR p_milestone_key IS NULL OR trim(p_milestone_key) = '' THEN
    RETURN false;
  END IF;

  SELECT referral_code INTO v_code
  FROM public.profiles
  WHERE id = v_user_id;

  IF v_code IS NULL OR trim(v_code) = '' THEN
    RETURN false;
  END IF;

  SELECT COALESCE(claimed_milestones, '[]'::jsonb)
  INTO v_current
  FROM public.promo_codes
  WHERE upper(code) = upper(trim(v_code))
  FOR UPDATE;

  IF v_current IS NULL THEN
    RETURN false;
  END IF;

  IF NOT (v_current @> to_jsonb(p_milestone_key)) THEN
    UPDATE public.promo_codes
    SET claimed_milestones = v_current || to_jsonb(p_milestone_key)
    WHERE upper(code) = upper(trim(v_code));
  END IF;

  RETURN true;
END;
$$;

-- 7. RPC: CAMPUS AMBASSADOR & STUDENT REFERRER LEADERBOARD (TOP 10)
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
BEGIN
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
      WHEN r.orders_cnt >= 30 THEN 'Gold'
      WHEN r.orders_cnt >= 15 THEN 'Silver'
      ELSE 'Bronze'
    END AS tier
  FROM ranked r
  ORDER BY r.orders_cnt DESC, r.is_amb DESC, r.promo_code ASC
  LIMIT 10;
END;
$$;

-- Notify PostgREST to reload schema cache
NOTIFY pgrst, 'reload schema';

