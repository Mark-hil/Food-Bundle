-- ============================================================================
-- Migration: Comprehensive Security Hardening & Bug Remediation Audit Fixes
-- Fixes covered:
--   1. Lock down guest_orders PII SELECT policy & add secure RPCs
--      (create_guest_order, get_guest_order_by_id) + delivery fee validation
--   2. Lock down admin_push_subscriptions RLS to admins only
--   3. Lock down subscriptions INSERT/UPDATE + fix conflicting drop triggers
--   4. Lock down promo_codes PII SELECT policy & add validate_promo_code +
--      get_my_referral_summary RPCs
--   5. Prevent profiles.referral_code self-overwrite & promo hijacking
--   6. Harden place_order(): self-referral block, server-side VIP/freebie tags,
--      delivery fee floor, concurrent loyalty_points row lock, zero-threshold
--      store credit redemption
--   7. Fix super_admin access on delivery_zones & legacy role = 'admin' checks
--   8. Tighten find_order_by_sponsor_code & get_order_for_sponsor_payment PII
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. LOCK DOWN GUEST_ORDERS PII & ADD SECURE RPCs
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Anyone can view guest orders by ID" ON public.guest_orders;

CREATE OR REPLACE FUNCTION public.validate_guest_order_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bundle_price NUMERIC;
  v_subtotal NUMERIC;
  v_promo RECORD;
  v_promo_discount NUMERIC := 0;
  v_free_threshold NUMERIC := 700;
  v_default_delivery_charge NUMERIC := 10;
  v_min_zone_fee NUMERIC := 10;
  v_min_expected_total NUMERIC;
BEGIN
  SELECT price INTO v_bundle_price
  FROM public.bundles
  WHERE id = NEW.bundle_id AND available = true;

  IF v_bundle_price IS NULL THEN
    RAISE EXCEPTION 'Selected bundle is not available.';
  END IF;

  IF NEW.quantity IS NULL OR NEW.quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be at least 1.';
  END IF;

  v_subtotal := v_bundle_price * NEW.quantity;

  SELECT
    COALESCE(free_delivery_threshold, 700),
    COALESCE(delivery_charge, 10)
  INTO v_free_threshold, v_default_delivery_charge
  FROM public.system_settings
  WHERE id = 1;

  SELECT COALESCE(MIN(delivery_fee), v_default_delivery_charge, 10)
  INTO v_min_zone_fee
  FROM public.delivery_zones
  WHERE is_active = true;

  NEW.delivery_fee := GREATEST(0, COALESCE(NEW.delivery_fee, 0));
  IF v_subtotal < v_free_threshold AND NEW.delivery_fee = 0 THEN
    NEW.delivery_fee := COALESCE(v_min_zone_fee, v_default_delivery_charge, 10);
  END IF;

  -- Server-side promo/ambassador code validation & atomic usage increment
  IF NEW.promo_code IS NOT NULL AND trim(NEW.promo_code) != '' THEN
    SELECT * INTO v_promo
    FROM public.promo_codes
    WHERE upper(code) = upper(trim(NEW.promo_code))
      AND is_active = true
      AND (expires_at IS NULL OR expires_at >= now())
      AND (max_uses IS NULL OR COALESCE(current_uses, 0) < max_uses)
    FOR UPDATE;

    IF v_promo.id IS NULL THEN
      RAISE EXCEPTION 'Promo or ambassador code is invalid, expired, or has reached its usage limit.';
    END IF;

    IF v_promo.min_order_amount IS NOT NULL AND v_subtotal < v_promo.min_order_amount THEN
      RAISE EXCEPTION 'Order subtotal does not meet the minimum required for this code.';
    END IF;

    IF v_promo.discount_type = 'percentage' THEN
      v_promo_discount := LEAST(v_subtotal, v_subtotal * (v_promo.discount_value / 100.0));
    ELSE
      v_promo_discount := LEAST(v_subtotal, v_promo.discount_value);
    END IF;

    NEW.promo_code := v_promo.code;
    NEW.discount_amount := v_promo_discount;

    UPDATE public.promo_codes
    SET current_uses = COALESCE(current_uses, 0) + 1
    WHERE id = v_promo.id;
  ELSE
    NEW.promo_code := NULL;
    NEW.discount_amount := 0;
  END IF;

  v_min_expected_total := GREATEST(0, v_subtotal + NEW.delivery_fee - COALESCE(NEW.discount_amount, 0));

  IF NEW.total_amount IS NULL OR (NEW.total_amount + 0.50) < v_min_expected_total THEN
    NEW.total_amount := v_min_expected_total;
  END IF;

  NEW.status := 'pending';
  NEW.payment_status := 'pending';
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_guest_order(
  p_bundle_id UUID,
  p_full_name TEXT,
  p_email TEXT,
  p_phone TEXT,
  p_quantity INT,
  p_delivery_address TEXT,
  p_delivery_date DATE DEFAULT NULL,
  p_delivery_time TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_pickup_pin TEXT DEFAULT NULL,
  p_custom_items JSONB DEFAULT NULL,
  p_promo_code TEXT DEFAULT NULL,
  p_delivery_fee NUMERIC DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.guest_orders;
  v_pin TEXT := COALESCE(NULLIF(trim(p_pickup_pin), ''), floor(1000 + random() * 9000)::INT::TEXT);
BEGIN
  INSERT INTO public.guest_orders (
    bundle_id,
    full_name,
    email,
    phone,
    quantity,
    total_amount,
    delivery_fee,
    delivery_address,
    delivery_date,
    delivery_time,
    notes,
    status,
    payment_status,
    pickup_pin,
    custom_items,
    promo_code,
    discount_amount
  ) VALUES (
    p_bundle_id,
    trim(p_full_name),
    trim(p_email),
    trim(p_phone),
    p_quantity,
    NULL,
    COALESCE(p_delivery_fee, 0),
    trim(p_delivery_address),
    p_delivery_date,
    p_delivery_time,
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    'pending',
    'pending',
    v_pin,
    p_custom_items,
    NULLIF(trim(COALESCE(p_promo_code, '')), ''),
    0
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'bundle_id', v_row.bundle_id,
    'full_name', v_row.full_name,
    'email', v_row.email,
    'phone', v_row.phone,
    'quantity', v_row.quantity,
    'total_amount', v_row.total_amount,
    'delivery_fee', v_row.delivery_fee,
    'discount_amount', v_row.discount_amount,
    'promo_code', v_row.promo_code,
    'status', v_row.status,
    'payment_status', v_row.payment_status,
    'delivery_address', v_row.delivery_address,
    'delivery_date', v_row.delivery_date,
    'delivery_time', v_row.delivery_time,
    'notes', v_row.notes,
    'created_at', v_row.created_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_guest_order(UUID, TEXT, TEXT, TEXT, INT, TEXT, DATE, TEXT, TEXT, TEXT, JSONB, TEXT, NUMERIC) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_guest_order_by_id(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.guest_orders;
  v_bundle RECORD;
BEGIN
  IF p_order_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_order
  FROM public.guest_orders
  WHERE id = p_order_id;

  IF v_order.id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT id, name, description, price, items, image_url, duration_days
  INTO v_bundle
  FROM public.bundles
  WHERE id = v_order.bundle_id;

  RETURN jsonb_build_object(
    'id', v_order.id,
    'bundle_id', v_order.bundle_id,
    'full_name', v_order.full_name,
    'email', v_order.email,
    'phone', v_order.phone,
    'quantity', v_order.quantity,
    'total_amount', v_order.total_amount,
    'delivery_fee', v_order.delivery_fee,
    'discount_amount', v_order.discount_amount,
    'promo_code', v_order.promo_code,
    'status', v_order.status,
    'payment_status', v_order.payment_status,
    'payment_reference', v_order.payment_reference,
    'delivery_address', v_order.delivery_address,
    'delivery_date', v_order.delivery_date,
    'delivery_time', v_order.delivery_time,
    'notes', v_order.notes,
    'custom_items', v_order.custom_items,
    'pickup_pin', CASE
      WHEN v_order.status NOT IN ('pending', 'cancelled') THEN v_order.pickup_pin
      ELSE NULL
    END,
    'created_at', v_order.created_at,
    'bundle', jsonb_build_object(
      'id', v_bundle.id,
      'name', COALESCE(v_bundle.name, 'Food Bundle'),
      'description', v_bundle.description,
      'price', v_bundle.price,
      'items', COALESCE(to_jsonb(v_bundle.items), '[]'::jsonb),
      'image_url', v_bundle.image_url,
      'duration_days', COALESCE(v_bundle.duration_days, 30)
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_guest_order_by_id(UUID) TO anon, authenticated;


-- ----------------------------------------------------------------------------
-- 2. LOCK DOWN ADMIN_PUSH_SUBSCRIPTIONS RLS TO ADMINS ONLY
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins can manage push subscriptions" ON public.admin_push_subscriptions;
CREATE POLICY "Admins can manage push subscriptions"
  ON public.admin_push_subscriptions FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ----------------------------------------------------------------------------
-- 3. LOCK DOWN SUBSCRIPTIONS INSERT/UPDATE & FIX CONFLICTING DROP TRIGGERS
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users create subscriptions" ON public.subscriptions;

CREATE OR REPLACE FUNCTION public.guard_student_subscription_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.student_id IS DISTINCT FROM OLD.student_id
     OR NEW.bundle_id IS DISTINCT FROM OLD.bundle_id
     OR NEW.quantity IS DISTINCT FROM OLD.quantity
     OR NEW.duration_months IS DISTINCT FROM OLD.duration_months
     OR NEW.deliveries_made IS DISTINCT FROM OLD.deliveries_made
     OR NEW.discount_percentage IS DISTINCT FROM OLD.discount_percentage
     OR NEW.frequency IS DISTINCT FROM OLD.frequency
     OR NEW.custom_items IS DISTINCT FROM OLD.custom_items THEN
    RAISE EXCEPTION 'Unauthorized: You cannot modify subscription plan quantity, bundle, or delivery counts.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status NOT IN ('active', 'paused', 'cancelled') THEN
    RAISE EXCEPTION 'Unauthorized: Invalid subscription status transition.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_student_subscription_update ON public.subscriptions;
CREATE TRIGGER trg_guard_student_subscription_update
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_student_subscription_update();

-- Fix conflicting drop trigger: Drop 2 & 3 creation and deliveries_made are now owned exclusively
-- by trg_sync_subscription_first_order (Order 1 confirmed -> 1) and dispatch_subscription_delivery()
-- (Drops 2 & 3 -> 2, 3). This trigger now ONLY marks status = 'completed' when the final drop is delivered.
CREATE OR REPLACE FUNCTION public.handle_subscription_delivery()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sub_record RECORD;
  v_undelivered_count INT := 0;
BEGIN
  IF OLD.status != 'delivered' AND NEW.status = 'delivered' AND NEW.subscription_id IS NOT NULL THEN
    SELECT * INTO sub_record FROM public.subscriptions WHERE id = NEW.subscription_id FOR UPDATE;
    IF sub_record.id IS NOT NULL
       AND COALESCE(sub_record.deliveries_made, 0) >= COALESCE(sub_record.duration_months, 3) THEN
      SELECT COUNT(*)::INT INTO v_undelivered_count
      FROM public.orders
      WHERE subscription_id = NEW.subscription_id
        AND id != NEW.id
        AND status NOT IN ('delivered', 'cancelled');

      IF v_undelivered_count = 0 THEN
        UPDATE public.subscriptions
        SET status = 'completed'
        WHERE id = NEW.subscription_id;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;


-- ----------------------------------------------------------------------------
-- 4. LOCK DOWN PROMO_CODES PII & ADD SECURE RPCs
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Anyone can read active promo codes" ON public.promo_codes;

CREATE OR REPLACE FUNCTION public.validate_promo_code(
  p_code TEXT,
  p_subtotal NUMERIC DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean TEXT := upper(trim(COALESCE(p_code, '')));
  v_promo RECORD;
  v_own_code TEXT;
  v_subtotal NUMERIC := GREATEST(0, COALESCE(p_subtotal, 0));
  v_discount NUMERIC := 0;
BEGIN
  IF v_clean = '' THEN
    RETURN jsonb_build_object('valid', false, 'error', 'Please enter a promo or ambassador code');
  END IF;

  IF auth.uid() IS NOT NULL THEN
    SELECT upper(trim(COALESCE(referral_code, ''))) INTO v_own_code
    FROM public.profiles
    WHERE id = auth.uid();

    IF v_own_code = v_clean THEN
      RETURN jsonb_build_object('valid', false, 'error', 'You cannot apply your own referral code on your order');
    END IF;
  END IF;

  SELECT
    id,
    code,
    discount_type,
    discount_value,
    min_order_amount,
    max_uses,
    current_uses,
    expires_at,
    is_active
  INTO v_promo
  FROM public.promo_codes
  WHERE upper(code) = v_clean
    AND is_active = true
  LIMIT 1;

  IF v_promo.id IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'error', 'Invalid or inactive promo code');
  END IF;

  IF v_promo.expires_at IS NOT NULL AND v_promo.expires_at < now() THEN
    RETURN jsonb_build_object('valid', false, 'error', 'This promo code has expired');
  END IF;

  IF v_promo.max_uses IS NOT NULL AND COALESCE(v_promo.current_uses, 0) >= v_promo.max_uses THEN
    RETURN jsonb_build_object('valid', false, 'error', 'This promo code has reached its usage limit');
  END IF;

  IF v_promo.min_order_amount IS NOT NULL AND v_subtotal > 0 AND v_subtotal < v_promo.min_order_amount THEN
    RETURN jsonb_build_object(
      'valid', false,
      'error', 'Minimum order amount of GH₵ ' || to_char(v_promo.min_order_amount, 'FM999990.00') || ' required for this promo'
    );
  END IF;

  IF v_promo.discount_type = 'percentage' THEN
    v_discount := LEAST(v_subtotal, v_subtotal * (v_promo.discount_value / 100.0));
  ELSE
    v_discount := LEAST(v_subtotal, v_promo.discount_value);
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'code', v_promo.code,
    'discount_type', v_promo.discount_type,
    'discount_value', v_promo.discount_value,
    'discount_amount', v_discount,
    'min_order_amount', v_promo.min_order_amount
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.validate_promo_code(TEXT, NUMERIC) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_referral_summary()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_code TEXT;
  v_phone TEXT;
  v_promo RECORD;
  v_confirmed_orders INT := 0;
  v_has_store_credit BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT referral_code, phone INTO v_code, v_phone
  FROM public.profiles
  WHERE id = v_user_id;

  IF v_code IS NULL OR trim(v_code) = '' THEN
    SELECT referral_code INTO v_code
    FROM public.referrals
    WHERE referrer_id = v_user_id
    ORDER BY created_at ASC
    LIMIT 1;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.loyalty_points
    WHERE student_id = v_user_id
      AND reference LIKE 'Commission Store Credit%'
  ) INTO v_has_store_credit;

  IF v_code IS NULL OR trim(v_code) = '' THEN
    RETURN jsonb_build_object(
      'referral_code', NULL,
      'confirmed_orders', 0,
      'has_store_credit_history', v_has_store_credit
    );
  END IF;

  v_code := upper(trim(v_code));

  SELECT * INTO v_promo
  FROM public.promo_codes
  WHERE upper(code) = v_code
  LIMIT 1;

  v_confirmed_orders := public.get_confirmed_order_count_for_code(v_code);

  RETURN jsonb_build_object(
    'referral_code', v_code,
    'discount_value', v_promo.discount_value,
    'commission_per_order', COALESCE(v_promo.commission_per_order, 0),
    'commission_paid', COALESCE(v_promo.commission_paid, 0),
    'store_credit_converted', COALESCE(v_promo.store_credit_converted, 0),
    'is_official_ambassador', COALESCE(v_promo.is_official_ambassador, false) OR COALESCE(v_promo.description, '') ILIKE 'Campus Ambassador%',
    'ambassador_hall', v_promo.ambassador_hall,
    'ambassador_phone', COALESCE(v_promo.ambassador_phone, v_phone),
    'payout_requested', COALESCE(v_promo.payout_requested, false),
    'payout_requested_at', v_promo.payout_requested_at,
    'claimed_milestones', COALESCE(v_promo.claimed_milestones, '[]'::jsonb),
    'description', v_promo.description,
    'confirmed_orders', v_confirmed_orders,
    'has_store_credit_history', v_has_store_credit OR COALESCE(v_promo.store_credit_converted, 0) > 0
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_referral_summary() TO authenticated;


-- ----------------------------------------------------------------------------
-- 5. PREVENT PROFILES.REFERRAL_CODE OVERWRITE & PROMO HIJACKING
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_unauthorized_referral_code_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.referral_code IS NOT DISTINCT FROM OLD.referral_code THEN
    RETURN NEW;
  END IF;

  IF current_setting('request.jwt.claim.role', true) = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR current_setting('app.allow_referral_code_update', true) = 'true'
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Unauthorized: Referral codes can only be assigned by administrators or generated once.';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_unauthorized_referral_code_change ON public.profiles;
CREATE TRIGGER trg_prevent_unauthorized_referral_code_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_unauthorized_referral_code_change();

CREATE OR REPLACE FUNCTION public.generate_student_referral_code(p_code TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_clean_code TEXT := upper(trim(COALESCE(p_code, '')));
  v_existing_code TEXT;
  v_full_name TEXT;
  v_phone TEXT;
  v_buyer_discount NUMERIC := 10.00;
  v_commission NUMERIC := 15.00;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_clean_code = '' OR length(v_clean_code) < 4 THEN
    RAISE EXCEPTION 'Invalid referral code';
  END IF;

  SELECT referral_code, full_name, phone
  INTO v_existing_code, v_full_name, v_phone
  FROM public.profiles
  WHERE id = v_user_id
  FOR UPDATE;

  IF v_existing_code IS NOT NULL AND trim(v_existing_code) != '' THEN
    RETURN upper(trim(v_existing_code));
  END IF;

  -- Prevent hijacking any existing promo or ambassador code
  IF EXISTS (SELECT 1 FROM public.promo_codes WHERE upper(code) = v_clean_code)
     OR EXISTS (SELECT 1 FROM public.profiles WHERE upper(referral_code) = v_clean_code AND id != v_user_id) THEN
    RAISE EXCEPTION 'This referral code already exists. Please try generating again.';
  END IF;

  SELECT
    COALESCE(referral_buyer_discount, 10.00),
    COALESCE(referral_commission_per_order, 15.00)
  INTO v_buyer_discount, v_commission
  FROM public.system_settings
  WHERE id = 1;

  v_buyer_discount := COALESCE(v_buyer_discount, 10.00);
  v_commission := COALESCE(v_commission, 15.00);

  PERFORM set_config('app.allow_referral_code_update', 'true', true);

  UPDATE public.profiles
  SET referral_code = v_clean_code
  WHERE id = v_user_id;

  INSERT INTO public.referrals (referrer_id, referral_code)
  VALUES (v_user_id, v_clean_code);

  INSERT INTO public.promo_codes (
    code,
    description,
    discount_type,
    discount_value,
    is_active,
    current_uses,
    ambassador_name,
    ambassador_phone,
    commission_per_order,
    commission_paid
  ) VALUES (
    v_clean_code,
    'Student Referral Code (' || COALESCE(NULLIF(trim(v_full_name), ''), 'Student') || ')',
    'fixed',
    v_buyer_discount,
    true,
    0,
    COALESCE(NULLIF(trim(v_full_name), ''), 'Student Referrer'),
    v_phone,
    v_commission,
    0
  );

  RETURN v_clean_code;
END;
$$;


-- ----------------------------------------------------------------------------
-- 6. HARDEN PLACE_ORDER() & CONVERT_COMMISSION_TO_STORE_CREDIT()
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.place_order(
  p_student_id UUID,
  p_bundle_id UUID,
  p_quantity INT,
  p_is_subscription BOOLEAN,
  p_delivery_address TEXT,
  p_delivery_time TEXT,
  p_delivery_date TEXT,
  p_notes TEXT,
  p_pickup_pin TEXT,
  p_custom_items JSONB,
  p_delivery_phone TEXT,
  p_total_amount NUMERIC,
  p_delivery_fee NUMERIC,
  p_use_points BOOLEAN,
  p_points_to_use INT,
  p_points_earned INT,
  p_promo_code TEXT DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
  v_subscription_id UUID := NULL;
  v_order_id UUID;
  v_parsed_date DATE := NULL;
  v_current_balance INT := 0;
  v_bundle_price NUMERIC := 0;
  v_subtotal NUMERIC := 0;
  v_sub_food_pct NUMERIC := 10;
  v_sub_delivery_pct NUMERIC := 100;
  v_free_threshold NUMERIC := 700;
  v_default_delivery_charge NUMERIC := 10;
  v_min_zone_fee NUMERIC := 10;
  v_redemption_ratio INT := 100;
  v_min_redeem INT := 500;
  v_enable_free_addon BOOLEAN := true;
  v_addon_min_orders INT := 3;
  v_enable_vip_free_delivery BOOLEAN := true;
  v_free_deliv_min_orders INT := 5;
  v_promo_discount NUMERIC := 0;
  v_points_discount NUMERIC := 0;
  v_sub_discount NUMERIC := 0;
  v_delivery_fee NUMERIC := 0;
  v_min_expected_total NUMERIC := 0;
  v_applied_promo_code TEXT := NULL;
  v_own_ref_code TEXT := NULL;
  v_own_promo RECORD;
  v_own_confirmed INT := 0;
  v_is_official_amb BOOLEAN := false;
  v_has_vip_free_deliv BOOLEAN := false;
  v_has_priority_packing BOOLEAN := false;
  v_has_unclaimed_addon BOOLEAN := false;
  v_has_store_credit_history BOOLEAN := false;
  v_sanitized_notes TEXT;
  v_note_prefixes TEXT[] := ARRAY[]::TEXT[];
  v_promo RECORD;
BEGIN
  IF auth.uid() IS NULL OR p_student_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Unauthorized: student_id must match authenticated user.';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than zero.';
  END IF;

  IF COALESCE(p_points_to_use, 0) < 0 OR COALESCE(p_points_earned, 0) < 0 THEN
    RAISE EXCEPTION 'Points values cannot be negative.';
  END IF;

  -- Lock the student's profile row to serialize loyalty points redemption and prevent race double-spend
  SELECT upper(trim(COALESCE(referral_code, '')))
  INTO v_own_ref_code
  FROM public.profiles
  WHERE id = p_student_id
  FOR UPDATE;

  IF v_own_ref_code = '' THEN
    v_own_ref_code := NULL;
  END IF;

  SELECT price INTO v_bundle_price
  FROM public.bundles
  WHERE id = p_bundle_id AND available = true;

  IF v_bundle_price IS NULL THEN
    RAISE EXCEPTION 'Selected bundle is not available.';
  END IF;

  SELECT
    COALESCE(subscription_food_discount_percent, 10),
    COALESCE(subscription_delivery_discount_percent, 100),
    COALESCE(free_delivery_threshold, 700),
    COALESCE(delivery_charge, 10),
    COALESCE(loyalty_redemption_ratio, 100),
    COALESCE(loyalty_min_points_to_redeem, 500),
    COALESCE(referral_enable_free_addon, true),
    COALESCE(referral_free_addon_min_orders, 3),
    COALESCE(referral_enable_vip_free_delivery, true),
    COALESCE(referral_free_delivery_min_orders, 5)
  INTO
    v_sub_food_pct,
    v_sub_delivery_pct,
    v_free_threshold,
    v_default_delivery_charge,
    v_redemption_ratio,
    v_min_redeem,
    v_enable_free_addon,
    v_addon_min_orders,
    v_enable_vip_free_delivery,
    v_free_deliv_min_orders
  FROM public.system_settings
  WHERE id = 1;

  v_redemption_ratio := COALESCE(NULLIF(v_redemption_ratio, 0), 100);
  v_min_redeem := COALESCE(v_min_redeem, 500);

  v_subtotal := v_bundle_price * p_quantity * (CASE WHEN p_is_subscription THEN 3 ELSE 1 END);

  IF p_is_subscription THEN
    v_sub_discount := v_subtotal * (v_sub_food_pct / 100.0);
  END IF;

  -- Validate & increment promo/ambassador code atomically if supplied
  IF p_promo_code IS NOT NULL AND trim(p_promo_code) != '' THEN
    IF v_own_ref_code IS NOT NULL AND upper(trim(p_promo_code)) = v_own_ref_code THEN
      RAISE EXCEPTION 'You cannot apply your own referral code on your own order.';
    END IF;

    SELECT * INTO v_promo
    FROM public.promo_codes
    WHERE upper(code) = upper(trim(p_promo_code))
      AND is_active = true
      AND (expires_at IS NULL OR expires_at >= now())
      AND (max_uses IS NULL OR COALESCE(current_uses, 0) < max_uses)
    FOR UPDATE;

    IF v_promo.id IS NULL THEN
      RAISE EXCEPTION 'Promo code is invalid, expired, or has reached its usage limit.';
    END IF;

    IF v_promo.min_order_amount IS NOT NULL AND v_subtotal < v_promo.min_order_amount THEN
      RAISE EXCEPTION 'Order subtotal does not meet the promo code minimum.';
    END IF;

    IF v_promo.discount_type = 'percentage' THEN
      v_promo_discount := LEAST(v_subtotal, v_subtotal * (v_promo.discount_value / 100.0));
    ELSE
      v_promo_discount := LEAST(v_subtotal, v_promo.discount_value);
    END IF;

    v_applied_promo_code := v_promo.code;

    UPDATE public.promo_codes
    SET current_uses = COALESCE(current_uses, 0) + 1
    WHERE id = v_promo.id;
  ELSE
    SELECT r.referral_code INTO v_applied_promo_code
    FROM public.referrals r
    WHERE r.referred_id = p_student_id
      AND COALESCE(r.reward_given, false) = false
    ORDER BY r.created_at ASC
    LIMIT 1;
  END IF;

  -- Server-side Ambassador / Referrer Privilege Verification
  IF v_own_ref_code IS NOT NULL THEN
    SELECT * INTO v_own_promo
    FROM public.promo_codes
    WHERE upper(code) = v_own_ref_code
    FOR UPDATE;

    v_own_confirmed := public.get_confirmed_order_count_for_code(v_own_ref_code);
    v_is_official_amb := COALESCE(v_own_promo.is_official_ambassador, false)
      OR COALESCE(v_own_promo.description, '') ILIKE 'Campus Ambassador%';

    v_has_vip_free_deliv := v_enable_vip_free_delivery AND (v_own_confirmed >= v_free_deliv_min_orders OR v_is_official_amb);
    v_has_priority_packing := v_is_official_amb OR v_own_confirmed >= v_addon_min_orders;
    v_has_unclaimed_addon := v_enable_free_addon
      AND v_own_confirmed >= v_addon_min_orders
      AND v_own_promo.id IS NOT NULL
      AND NOT (COALESCE(v_own_promo.claimed_milestones, '[]'::jsonb) @> to_jsonb('free_addon_3'::TEXT));
  END IF;

  -- Validate non-negative delivery fee (only 0 when legitimately waived by threshold, subscription, or VIP)
  SELECT COALESCE(MIN(delivery_fee), v_default_delivery_charge, 10)
  INTO v_min_zone_fee
  FROM public.delivery_zones
  WHERE is_active = true;

  v_delivery_fee := GREATEST(0, COALESCE(p_delivery_fee, 0));
  IF NOT (
    v_subtotal >= v_free_threshold
    OR (p_is_subscription AND v_sub_delivery_pct >= 100)
    OR v_has_vip_free_deliv
  ) AND v_delivery_fee = 0 THEN
    v_delivery_fee := COALESCE(v_min_zone_fee, v_default_delivery_charge, 10) * (CASE WHEN p_is_subscription THEN 3 ELSE 1 END);
  END IF;

  -- Check current loyalty points balance before allowing redemption
  SELECT balance INTO v_current_balance
  FROM public.loyalty_points
  WHERE student_id = p_student_id
  ORDER BY created_at DESC
  LIMIT 1;

  v_current_balance := COALESCE(v_current_balance, 0);

  SELECT EXISTS (
    SELECT 1 FROM public.loyalty_points
    WHERE student_id = p_student_id
      AND reference LIKE 'Commission Store Credit%'
  ) INTO v_has_store_credit_history;

  IF p_use_points AND COALESCE(p_points_to_use, 0) > 0 THEN
    IF v_current_balance < v_min_redeem AND NOT v_has_store_credit_history THEN
      RAISE EXCEPTION 'Minimum loyalty points threshold not met.';
    END IF;
    IF p_points_to_use > v_current_balance THEN
      RAISE EXCEPTION 'Insufficient loyalty points balance.';
    END IF;
    v_points_discount := LEAST(v_subtotal, (p_points_to_use::NUMERIC / v_redemption_ratio));
  END IF;

  v_min_expected_total := GREATEST(0, v_subtotal + v_delivery_fee - v_promo_discount - v_points_discount - v_sub_discount);
  IF p_total_amount IS NULL OR (p_total_amount + 0.50) < v_min_expected_total THEN
    RAISE EXCEPTION 'Invalid order total amount.';
  END IF;

  -- Sanitize client-supplied notes & attach authoritative server-verified tags
  v_sanitized_notes := COALESCE(p_notes, '');
  v_sanitized_notes := regexp_replace(v_sanitized_notes, '\[VIP AMBASSADOR PRIORITY\]', '', 'gi');
  v_sanitized_notes := regexp_replace(v_sanitized_notes, '\[MILESTONE FREEBIE:[^\]]*\]', '', 'gi');
  v_sanitized_notes := regexp_replace(v_sanitized_notes, '\[SEMESTER SUBSCRIPTION:[^\]]*\]', '', 'gi');
  v_sanitized_notes := trim(v_sanitized_notes);

  IF p_is_subscription THEN
    v_note_prefixes := array_append(v_note_prefixes, '[SEMESTER SUBSCRIPTION: Delivery 1 of 3]');
  END IF;
  IF v_has_priority_packing THEN
    v_note_prefixes := array_append(v_note_prefixes, '[VIP AMBASSADOR PRIORITY]');
  END IF;
  IF v_has_unclaimed_addon THEN
    v_note_prefixes := array_append(v_note_prefixes, '[MILESTONE FREEBIE: Free Indomie/Gari/Sugar Add-on Pack]');
    UPDATE public.promo_codes
    SET claimed_milestones = COALESCE(claimed_milestones, '[]'::jsonb) || to_jsonb('free_addon_3'::TEXT)
    WHERE id = v_own_promo.id;
  END IF;

  IF v_sanitized_notes != '' THEN
    v_note_prefixes := array_append(v_note_prefixes, v_sanitized_notes);
  END IF;
  v_sanitized_notes := NULLIF(array_to_string(v_note_prefixes, ' '), '');

  IF p_delivery_date IS NOT NULL AND p_delivery_date != '' THEN
    v_parsed_date := p_delivery_date::DATE;
  END IF;

  IF p_is_subscription THEN
    INSERT INTO public.subscriptions (
      student_id,
      bundle_id,
      frequency,
      quantity,
      delivery_address,
      delivery_time,
      status,
      next_delivery_date,
      duration_months,
      deliveries_made,
      custom_items
    ) VALUES (
      p_student_id,
      p_bundle_id,
      'monthly',
      p_quantity,
      p_delivery_address,
      p_delivery_time,
      'active',
      COALESCE(v_parsed_date, CURRENT_DATE),
      3,
      0,
      p_custom_items
    ) RETURNING id INTO v_subscription_id;
  END IF;

  INSERT INTO public.orders (
    student_id,
    bundle_id,
    subscription_id,
    quantity,
    total_amount,
    delivery_fee,
    delivery_address,
    delivery_date,
    delivery_time,
    notes,
    status,
    pickup_pin,
    custom_items,
    delivery_phone,
    promo_code,
    discount_amount
  ) VALUES (
    p_student_id,
    p_bundle_id,
    v_subscription_id,
    p_quantity,
    p_total_amount,
    v_delivery_fee,
    p_delivery_address,
    v_parsed_date,
    p_delivery_time,
    v_sanitized_notes,
    'pending',
    p_pickup_pin,
    p_custom_items,
    p_delivery_phone,
    v_applied_promo_code,
    v_promo_discount
  ) RETURNING id INTO v_order_id;

  INSERT INTO public.transactions (
    order_id,
    student_id,
    amount,
    status
  ) VALUES (
    v_order_id,
    p_student_id,
    p_total_amount,
    'pending'
  );

  IF p_use_points AND COALESCE(p_points_to_use, 0) > 0 THEN
    v_current_balance := v_current_balance - p_points_to_use;
    INSERT INTO public.loyalty_points (
      student_id,
      points,
      balance,
      type,
      reference
    ) VALUES (
      p_student_id,
      -p_points_to_use,
      v_current_balance,
      'redeemed',
      'Order ' || substring(v_order_id::text from 1 for 8)
    );
  END IF;

  RETURN v_order_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Lock profiles row inside convert_commission_to_store_credit to serialize balance inserts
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
  WHERE id = v_user_id
  FOR UPDATE;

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


-- ----------------------------------------------------------------------------
-- 7. FIX SUPER_ADMIN ACCESS ON DELIVERY_ZONES & LEGACY ADMIN POLICIES
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Allow admin full access on delivery_zones" ON public.delivery_zones;
CREATE POLICY "Allow admin full access on delivery_zones"
  ON public.delivery_zones FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can manage bundles" ON public.bundles;
CREATE POLICY "Admins can manage bundles"
  ON public.bundles FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update orders" ON public.orders;
CREATE POLICY "Admins can update orders"
  ON public.orders FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update settings" ON public.system_settings;
CREATE POLICY "Admins can update settings"
  ON public.system_settings FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Users view own referrals" ON public.referrals;
CREATE POLICY "Users view own referrals"
  ON public.referrals FOR SELECT
  TO authenticated
  USING (referrer_id = auth.uid() OR referred_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users view own points" ON public.loyalty_points;
CREATE POLICY "Users view own points"
  ON public.loyalty_points FOR SELECT
  TO authenticated
  USING (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users view own subscriptions" ON public.subscriptions;
CREATE POLICY "Users view own subscriptions"
  ON public.subscriptions FOR SELECT
  TO authenticated
  USING (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Students can view own transactions" ON public.transactions;
CREATE POLICY "Students can view own transactions"
  ON public.transactions FOR SELECT
  TO authenticated
  USING (student_id = auth.uid() OR public.is_admin());


-- ----------------------------------------------------------------------------
-- 8. TIGHTEN SPONSOR PAYMENT LOOKUP PII & PREFIX LENGTH
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_order_for_sponsor_payment(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_student RECORD;
  v_bundle RECORD;
  v_is_owner_or_staff BOOLEAN := false;
BEGIN
  IF p_order_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id;

  IF v_order.id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT full_name, email, phone
  INTO v_student
  FROM public.profiles
  WHERE id = v_order.student_id;

  SELECT id, name, description, price, items, image_url, duration_days
  INTO v_bundle
  FROM public.bundles
  WHERE id = v_order.bundle_id;

  v_is_owner_or_staff := (auth.uid() = v_order.student_id) OR public.is_staff();

  RETURN jsonb_build_object(
    'id', v_order.id,
    'student_id', v_order.student_id,
    'bundle_id', v_order.bundle_id,
    'subscription_id', v_order.subscription_id,
    'quantity', v_order.quantity,
    'total_amount', v_order.total_amount,
    'delivery_fee', v_order.delivery_fee,
    'discount_amount', v_order.discount_amount,
    'promo_code', v_order.promo_code,
    'status', v_order.status,
    'delivery_address', v_order.delivery_address,
    'delivery_date', v_order.delivery_date,
    'delivery_time', v_order.delivery_time,
    'delivery_phone', CASE WHEN v_is_owner_or_staff THEN v_order.delivery_phone ELSE NULL END,
    'notes', v_order.notes,
    'custom_items', v_order.custom_items,
    'pickup_pin', CASE
      WHEN v_order.status NOT IN ('pending', 'cancelled') THEN v_order.pickup_pin
      ELSE NULL
    END,
    'created_at', v_order.created_at,
    'student_name', COALESCE(v_student.full_name, 'Student'),
    'student_email', CASE
      WHEN v_is_owner_or_staff THEN COALESCE(v_student.email, 'sponsor@food-bundle.com')
      ELSE 'sponsor@food-bundle.com'
    END,
    'student_phone', CASE
      WHEN v_is_owner_or_staff THEN COALESCE(v_order.delivery_phone, v_student.phone, '')
      ELSE ''
    END,
    'bundle', jsonb_build_object(
      'id', v_bundle.id,
      'name', COALESCE(v_bundle.name, 'Student Food Bundle'),
      'description', v_bundle.description,
      'price', v_bundle.price,
      'items', COALESCE(to_jsonb(v_bundle.items), '[]'::jsonb),
      'image_url', v_bundle.image_url,
      'duration_days', COALESCE(v_bundle.duration_days, 30)
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.find_order_by_sponsor_code(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean TEXT := lower(regexp_replace(trim(COALESCE(p_code, '')), '^#', ''));
  v_order_id UUID;
BEGIN
  IF length(v_clean) < 8 THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_order_id
  FROM public.orders
  WHERE status = 'pending'
    AND (lower(id::text) = v_clean OR lower(id::text) LIKE (v_clean || '%'))
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_order_id IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN public.get_order_for_sponsor_payment(v_order_id);
END;
$$;

NOTIFY pgrst, 'reload schema';

