-- ============================================================================
-- Migration: Fix non-existent `bundles.duration_days` column in payment RPCs
-- Cause: `bundles` has `delivery_days`, not `duration_days`. Both
-- `get_guest_order_by_id` and `get_order_for_sponsor_payment` selected
-- `duration_days`, causing HTTP 400 (42703) on /guest-payment and sponsor links.
-- ============================================================================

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

  SELECT id, name, description, price, items, image_url, delivery_days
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
      'delivery_days', v_bundle.delivery_days,
      'duration_days', 30
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_guest_order_by_id(UUID) TO anon, authenticated;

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

  SELECT id, name, description, price, items, image_url, delivery_days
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
      'delivery_days', v_bundle.delivery_days,
      'duration_days', 30
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_order_for_sponsor_payment(UUID) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

