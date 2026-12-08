-- ============================================================================
-- Migration: Second-Pass Security Hardening & Live Support Tickets Persistence
-- Fixes covered:
--   1. Drop direct student INSERT on orders & enforce column immutability on
--      student UPDATE (cancel pending / confirm delivery only)
--   2. Drop direct user INSERT on referrals (commission theft vector) & remove
--      referrals-table fallback from get_my_referral_summary,
--      request_referral_payout, and convert_commission_to_store_credit
--   3. Lock profiles row FOR UPDATE before reading/inserting loyalty_points in
--      convert_commission_to_store_credit and award_loyalty_points_on_order_confirmed
--   4. Drop direct student INSERT on transactions
--   5. Restrict inventory_items SELECT to admins (stop exposing wholesale costs)
--   6. Revoke client EXECUTE on legacy claim_referral_milestone RPC
--   7. Create real support_tickets & support_ticket_messages tables with RLS
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. LOCK DOWN ORDERS DIRECT INSERT & STUDENT UPDATE IMMUTABILITY
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Students can create orders" ON public.orders;

DROP POLICY IF EXISTS "Students can cancel own pending orders" ON public.orders;
CREATE POLICY "Students can cancel own pending orders"
  ON public.orders FOR UPDATE
  TO authenticated
  USING (student_id = auth.uid() AND status = 'pending')
  WITH CHECK (student_id = auth.uid() AND status = 'cancelled');

CREATE OR REPLACE FUNCTION public.guard_student_order_updates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow service_role, DB superusers/migrations, and staff (admins, packers, drivers, support)
  IF current_setting('request.jwt.claim.role', true) = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR public.is_admin()
     OR public.is_staff() THEN
    RETURN NEW;
  END IF;

  -- For non-staff callers (students), forbid mutating any column other than allowed status transitions
  IF NEW.student_id IS DISTINCT FROM OLD.student_id
     OR NEW.bundle_id IS DISTINCT FROM OLD.bundle_id
     OR NEW.subscription_id IS DISTINCT FROM OLD.subscription_id
     OR NEW.quantity IS DISTINCT FROM OLD.quantity
     OR NEW.total_amount IS DISTINCT FROM OLD.total_amount
     OR NEW.delivery_fee IS DISTINCT FROM OLD.delivery_fee
     OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
     OR NEW.promo_code IS DISTINCT FROM OLD.promo_code
     OR NEW.pickup_pin IS DISTINCT FROM OLD.pickup_pin
     OR NEW.custom_items IS DISTINCT FROM OLD.custom_items
     OR NEW.notes IS DISTINCT FROM OLD.notes
     OR NEW.driver_id IS DISTINCT FROM OLD.driver_id
     OR NEW.delivery_address IS DISTINCT FROM OLD.delivery_address
     OR NEW.delivery_date IS DISTINCT FROM OLD.delivery_date
     OR NEW.delivery_time IS DISTINCT FROM OLD.delivery_time
     OR NEW.delivery_phone IS DISTINCT FROM OLD.delivery_phone THEN
    RAISE EXCEPTION 'Unauthorized: Order details cannot be modified directly.';
  END IF;

  -- Allow only pending -> cancelled OR ready/out_for_delivery -> delivered
  IF NOT (
    (OLD.status = 'pending' AND NEW.status = 'cancelled')
    OR (OLD.status IN ('ready', 'out_for_delivery') AND NEW.status = 'delivered')
  ) THEN
    RAISE EXCEPTION 'Unauthorized status transition from % to %.', OLD.status, NEW.status;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_student_order_updates ON public.orders;
CREATE TRIGGER trg_guard_student_order_updates
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_student_order_updates();


-- ----------------------------------------------------------------------------
-- 2. LOCK DOWN REFERRALS INSERT & REMOVE COMMISSION FALLBACK VECTOR
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users create referrals" ON public.referrals;
DROP POLICY IF EXISTS "Admins can insert referrals" ON public.referrals;
CREATE POLICY "Admins can insert referrals"
  ON public.referrals FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- Update get_my_referral_summary to resolve code strictly from profiles.referral_code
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

-- Update request_referral_payout to resolve code strictly from profiles.referral_code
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


-- ----------------------------------------------------------------------------
-- 3. SERIALIZE LOYALTY_POINTS UPDATES WITH PROFILES ROW LOCK & STRICT CODE LOOKUP
-- ----------------------------------------------------------------------------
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

  -- Lock user's profile row to serialize concurrent loyalty_points writes & read canonical referral_code
  SELECT referral_code INTO v_code
  FROM public.profiles
  WHERE id = v_user_id
  FOR UPDATE;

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

CREATE OR REPLACE FUNCTION public.award_loyalty_points_on_order_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_step_amount NUMERIC := 10;
  v_step_points INT := 10;
  v_points_earned INT := 0;
  v_current_balance INT := 0;
  v_ref TEXT;
  v_referral RECORD;
  v_referrer_balance INT := 0;
  v_bonus_points INT := 200;
BEGIN
  IF OLD.status = 'pending' AND NEW.status = 'confirmed' AND COALESCE(NEW.total_amount, 0) > 0 THEN
    v_ref := 'Order ' || substring(NEW.id::text from 1 for 8);

    -- Serialize balance updates for the buyer
    PERFORM 1 FROM public.profiles WHERE id = NEW.student_id FOR UPDATE;

    IF NOT EXISTS (
      SELECT 1 FROM public.loyalty_points
      WHERE student_id = NEW.student_id
        AND type = 'earned'
        AND reference = v_ref
    ) THEN
      SELECT
        COALESCE(NULLIF(loyalty_earn_step_amount, 0), 10),
        COALESCE(loyalty_earn_step_points, 10)
      INTO v_step_amount, v_step_points
      FROM public.system_settings
      WHERE id = 1;

      v_step_amount := COALESCE(NULLIF(v_step_amount, 0), 10);
      v_step_points := COALESCE(v_step_points, 10);
      v_points_earned := floor(NEW.total_amount / v_step_amount)::INT * v_step_points;

      IF v_points_earned > 0 THEN
        SELECT balance INTO v_current_balance
        FROM public.loyalty_points
        WHERE student_id = NEW.student_id
        ORDER BY created_at DESC
        LIMIT 1;

        v_current_balance := COALESCE(v_current_balance, 0) + v_points_earned;

        INSERT INTO public.loyalty_points (
          student_id,
          points,
          balance,
          type,
          reference
        ) VALUES (
          NEW.student_id,
          v_points_earned,
          v_current_balance,
          'earned',
          v_ref
        );
      END IF;
    END IF;

    -- Award 200 bonus loyalty points to the referrer on the referred friend's first confirmed order
    SELECT * INTO v_referral
    FROM public.referrals
    WHERE referred_id = NEW.student_id
      AND COALESCE(reward_given, false) = false
    ORDER BY created_at ASC
    LIMIT 1
    FOR UPDATE;

    IF v_referral.id IS NOT NULL THEN
      UPDATE public.referrals
      SET reward_given = true
      WHERE id = v_referral.id;

      PERFORM 1 FROM public.profiles WHERE id = v_referral.referrer_id FOR UPDATE;

      SELECT balance INTO v_referrer_balance
      FROM public.loyalty_points
      WHERE student_id = v_referral.referrer_id
      ORDER BY created_at DESC
      LIMIT 1;

      v_referrer_balance := COALESCE(v_referrer_balance, 0) + v_bonus_points;

      INSERT INTO public.loyalty_points (
        student_id,
        points,
        balance,
        type,
        reference
      ) VALUES (
        v_referral.referrer_id,
        v_bonus_points,
        v_referrer_balance,
        'bonus',
        'Referral Bonus (' || substring(NEW.student_id::text from 1 for 8) || ')'
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;


-- ----------------------------------------------------------------------------
-- 4. LOCK DOWN TRANSACTIONS DIRECT STUDENT INSERT
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Students can create transactions" ON public.transactions;
DROP POLICY IF EXISTS "Admins can insert transactions" ON public.transactions;
CREATE POLICY "Admins can insert transactions"
  ON public.transactions FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());


-- ----------------------------------------------------------------------------
-- 5. RESTRICT INVENTORY_ITEMS WHOLESALE COSTS TO ADMINS ONLY
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Anyone can view inventory items" ON public.inventory_items;
DROP POLICY IF EXISTS "Admins can view inventory items" ON public.inventory_items;
CREATE POLICY "Admins can view inventory items"
  ON public.inventory_items FOR SELECT
  TO authenticated
  USING (public.is_admin());


-- ----------------------------------------------------------------------------
-- 6. REVOKE DIRECT CLIENT EXECUTION ON CLAIM_REFERRAL_MILESTONE
-- ----------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.claim_referral_milestone(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_referral_milestone(TEXT) TO service_role;


-- ----------------------------------------------------------------------------
-- 7. CREATE REAL SUPPORT TICKETS & MESSAGES TABLES WITH STRICT RLS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject TEXT NOT NULL CHECK (char_length(trim(subject)) BETWEEN 3 AND 200),
  category TEXT NOT NULL CHECK (category IN ('order', 'delivery', 'payment', 'account', 'quality', 'other')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 5 AND 5000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.support_ticket_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_staff BOOLEAN NOT NULL DEFAULT false,
  message TEXT NOT NULL CHECK (char_length(trim(message)) BETWEEN 1 AND 3000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_student ON public.support_tickets(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket ON public.support_ticket_messages(ticket_id, created_at ASC);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students view own support tickets" ON public.support_tickets;
CREATE POLICY "Students view own support tickets"
  ON public.support_tickets FOR SELECT
  TO authenticated
  USING (student_id = auth.uid() OR public.is_staff());

DROP POLICY IF EXISTS "Students create own support tickets" ON public.support_tickets;
CREATE POLICY "Students create own support tickets"
  ON public.support_tickets FOR INSERT
  TO authenticated
  WITH CHECK (student_id = auth.uid() AND status = 'open');

DROP POLICY IF EXISTS "Staff update support tickets" ON public.support_tickets;
CREATE POLICY "Staff update support tickets"
  ON public.support_tickets FOR UPDATE
  TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Users view messages on own tickets" ON public.support_ticket_messages;
CREATE POLICY "Users view messages on own tickets"
  ON public.support_ticket_messages FOR SELECT
  TO authenticated
  USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = support_ticket_messages.ticket_id
        AND t.student_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Students reply to own open tickets" ON public.support_ticket_messages;
CREATE POLICY "Students reply to own open tickets"
  ON public.support_ticket_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND (
      (public.is_staff() AND is_staff = true)
      OR (
        is_staff = false
        AND EXISTS (
          SELECT 1 FROM public.support_tickets t
          WHERE t.id = support_ticket_messages.ticket_id
            AND t.student_id = auth.uid()
            AND t.status != 'resolved'
        )
      )
    )
  );

CREATE OR REPLACE FUNCTION public.bump_support_ticket_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.support_tickets
  SET updated_at = now()
  WHERE id = NEW.ticket_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bump_support_ticket_updated_at ON public.support_ticket_messages;
CREATE TRIGGER trg_bump_support_ticket_updated_at
  AFTER INSERT ON public.support_ticket_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.bump_support_ticket_updated_at();

NOTIFY pgrst, 'reload schema';

