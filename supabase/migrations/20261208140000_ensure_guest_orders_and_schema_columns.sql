-- ============================================================================
-- Migration: Ensure all expected columns exist on guest_orders & orders
-- Fixes: column "custom_items" of relation "guest_orders" does not exist
-- ============================================================================

-- 1. Ensure all expected columns on public.guest_orders exist
ALTER TABLE public.guest_orders
  ADD COLUMN IF NOT EXISTS delivery_fee NUMERIC(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_date DATE,
  ADD COLUMN IF NOT EXISTS delivery_time TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS pickup_pin VARCHAR(4),
  ADD COLUMN IF NOT EXISTS custom_items JSONB,
  ADD COLUMN IF NOT EXISTS promo_code TEXT,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS driver_id UUID REFERENCES public.profiles(id);

CREATE INDEX IF NOT EXISTS idx_guest_orders_promo_code ON public.guest_orders(promo_code);
CREATE INDEX IF NOT EXISTS idx_guest_orders_driver_id ON public.guest_orders(driver_id);

-- Ensure guest_orders status check constraint includes all valid statuses including out_for_delivery
DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  FOR v_constraint_name IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'guest_orders'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%status%'
      AND pg_get_constraintdef(con.oid) NOT ILIKE '%payment_status%'
  LOOP
    EXECUTE format('ALTER TABLE public.guest_orders DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
  END LOOP;
END $$;

ALTER TABLE public.guest_orders
  ADD CONSTRAINT guest_orders_status_check
  CHECK (status IN ('pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled'));

-- 2. Ensure all expected columns on public.orders exist
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_fee NUMERIC(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_phone TEXT,
  ADD COLUMN IF NOT EXISTS pickup_pin VARCHAR(4),
  ADD COLUMN IF NOT EXISTS custom_items JSONB,
  ADD COLUMN IF NOT EXISTS promo_code TEXT,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS driver_id UUID REFERENCES public.profiles(id);

CREATE INDEX IF NOT EXISTS idx_orders_promo_code ON public.orders(promo_code);

NOTIFY pgrst, 'reload schema';

