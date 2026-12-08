-- ============================================================================
-- Migration: Semester Food Management Operating System
--   1. Public Sponsor / Parent Payment Summary RPC (get_order_for_sponsor_payment)
--      so parents can view & pay for a student's pending order via a shared link
--      without needing the student's login credentials.
--   2. Automatic subscription Delivery 1 counter update when Order 1 is confirmed.
--   3. Student RPC (request_next_subscription_drop) to schedule/request their
--      next pre-paid semester delivery when their hostel pantry runs low.
--   4. Admin RPC (dispatch_subscription_delivery) to dispatch Delivery 2 of 3
--      and Delivery 3 of 3 as pre-paid orders in one click.
-- ============================================================================

-- 1. RPC: GET ORDER SUMMARY FOR PARENT / SPONSOR PAYMENT LINK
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

  SELECT full_name, email, phone, student_id
  INTO v_student
  FROM public.profiles
  WHERE id = v_order.student_id;

  SELECT id, name, description, price, items, image_url, duration_days
  INTO v_bundle
  FROM public.bundles
  WHERE id = v_order.bundle_id;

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
    'delivery_phone', v_order.delivery_phone,
    'notes', v_order.notes,
    'custom_items', v_order.custom_items,
    'created_at', v_order.created_at,
    'student_name', COALESCE(v_student.full_name, 'Student'),
    'student_email', COALESCE(v_student.email, 'sponsor@food-bundle.com'),
    'student_phone', COALESCE(v_order.delivery_phone, v_student.phone, ''),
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

GRANT EXECUTE ON FUNCTION public.get_order_for_sponsor_payment(UUID) TO anon, authenticated;

-- 2. TRIGGER: WHEN ORDER 1 OF A SEMESTER SUBSCRIPTION IS CONFIRMED,
--    INCREMENT subscriptions.deliveries_made FROM 0 TO 1 AND SET next_delivery_date (+30 DAYS)
CREATE OR REPLACE FUNCTION public.sync_subscription_on_first_order_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status = 'pending' AND NEW.status = 'confirmed' AND NEW.subscription_id IS NOT NULL THEN
    UPDATE public.subscriptions
    SET
      deliveries_made = GREATEST(COALESCE(deliveries_made, 0), 1),
      next_delivery_date = COALESCE(NEW.delivery_date, CURRENT_DATE) + INTERVAL '30 days'
    WHERE id = NEW.subscription_id
      AND COALESCE(deliveries_made, 0) = 0;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_subscription_first_order ON public.orders;
CREATE TRIGGER trg_sync_subscription_first_order
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_subscription_on_first_order_confirmed();

-- Backfill any existing confirmed first subscription orders where deliveries_made is still 0
UPDATE public.subscriptions s
SET
  deliveries_made = 1,
  next_delivery_date = COALESCE(s.next_delivery_date, CURRENT_DATE) + INTERVAL '30 days'
FROM public.orders o
WHERE o.subscription_id = s.id
  AND o.status NOT IN ('pending', 'cancelled')
  AND COALESCE(s.deliveries_made, 0) = 0;

-- 3. STUDENT RPC: SCHEDULE OR REQUEST NEXT SEMESTER SUBSCRIPTION DROP EARLY
CREATE OR REPLACE FUNCTION public.request_next_subscription_drop(
  p_subscription_id UUID,
  p_preferred_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_sub RECORD;
  v_target_date DATE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_sub
  FROM public.subscriptions
  WHERE id = p_subscription_id
    AND student_id = v_user_id
  FOR UPDATE;

  IF v_sub.id IS NULL THEN
    RAISE EXCEPTION 'Subscription not found.';
  END IF;

  IF v_sub.status != 'active' THEN
    RAISE EXCEPTION 'Only active subscriptions can schedule a delivery drop. Resume your subscription first.';
  END IF;

  IF COALESCE(v_sub.deliveries_made, 0) >= COALESCE(v_sub.duration_months, 3) THEN
    RAISE EXCEPTION 'All deliveries for this semester plan have already been dispatched.';
  END IF;

  v_target_date := GREATEST(CURRENT_DATE + 1, COALESCE(p_preferred_date, CURRENT_DATE + 1));

  UPDATE public.subscriptions
  SET next_delivery_date = v_target_date
  WHERE id = v_sub.id;

  RETURN jsonb_build_object(
    'success', true,
    'subscription_id', v_sub.id,
    'next_delivery_date', v_target_date,
    'next_drop_number', COALESCE(v_sub.deliveries_made, 1) + 1,
    'duration_months', COALESCE(v_sub.duration_months, 3)
  );
END;
$$;

-- 4. ADMIN RPC: DISPATCH NEXT PRE-PAID SEMESTER SUBSCRIPTION DELIVERY (DELIVERY 2 OR 3 OF 3)
CREATE OR REPLACE FUNCTION public.dispatch_subscription_delivery(p_subscription_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role TEXT;
  v_sub RECORD;
  v_student_phone TEXT;
  v_next_drop_num INT;
  v_duration INT;
  v_pin TEXT;
  v_order_id UUID;
  v_delivery_date DATE;
BEGIN
  SELECT role INTO v_caller_role
  FROM public.profiles
  WHERE id = auth.uid();

  IF v_caller_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Only administrators can dispatch semester subscription deliveries.';
  END IF;

  SELECT * INTO v_sub
  FROM public.subscriptions
  WHERE id = p_subscription_id
  FOR UPDATE;

  IF v_sub.id IS NULL THEN
    RAISE EXCEPTION 'Subscription not found.';
  END IF;

  v_duration := COALESCE(v_sub.duration_months, 3);
  v_next_drop_num := COALESCE(v_sub.deliveries_made, 1) + 1;

  IF COALESCE(v_sub.deliveries_made, 0) >= v_duration THEN
    RAISE EXCEPTION 'All % deliveries for this semester subscription have already been completed.', v_duration;
  END IF;

  SELECT phone INTO v_student_phone
  FROM public.profiles
  WHERE id = v_sub.student_id;

  v_pin := floor(1000 + random() * 9000)::INT::TEXT;
  v_delivery_date := GREATEST(CURRENT_DATE + 1, COALESCE(v_sub.next_delivery_date::DATE, CURRENT_DATE + 1));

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
    delivery_phone
  ) VALUES (
    v_sub.student_id,
    v_sub.bundle_id,
    v_sub.id,
    COALESCE(v_sub.quantity, 1),
    0,
    0,
    v_sub.delivery_address,
    v_delivery_date,
    v_sub.delivery_time,
    '[SEMESTER SUBSCRIPTION: Delivery ' || v_next_drop_num || ' of ' || v_duration || '] Pre-paid semester drop',
    'confirmed',
    v_pin,
    v_sub.custom_items,
    v_student_phone
  ) RETURNING id INTO v_order_id;

  UPDATE public.subscriptions
  SET
    deliveries_made = v_next_drop_num,
    next_delivery_date = v_delivery_date + INTERVAL '30 days'
  WHERE id = v_sub.id;

  RETURN jsonb_build_object(
    'success', true,
    'order_id', v_order_id,
    'student_id', v_sub.student_id,
    'delivery_phone', v_student_phone,
    'pickup_pin', v_pin,
    'drop_number', v_next_drop_num,
    'duration_months', v_duration
  );
END;
$$;

NOTIFY pgrst, 'reload schema';

