-- ============================================================================
-- Migration: Parent / Sponsor Order Code Lookup RPC
--   Allows a parent/guardian to look up a student's pending order by either
--   the full UUID or the 8-character short Order Code sent via SMS.
-- ============================================================================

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
  IF length(v_clean) < 6 THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_order_id
  FROM public.orders
  WHERE lower(id::text) = v_clean
     OR lower(id::text) LIKE (v_clean || '%')
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_order_id IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN public.get_order_for_sponsor_payment(v_order_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.find_order_by_sponsor_code(TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

