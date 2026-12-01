-- ============================================================================
-- Migration: Profitable Semester Subscription Margin Protection
--   Updates default subscription_food_discount_percent from 40% (below cost)
--   to 10% off food + 100% subscriber delivery discount (Free Delivery on all
--   3 semester drops) to protect unit economics while giving students strong savings.
-- ============================================================================

ALTER TABLE public.system_settings
  ALTER COLUMN subscription_food_discount_percent SET DEFAULT 10,
  ALTER COLUMN subscription_delivery_discount_percent SET DEFAULT 100;

-- Update live row if it was still on the old 40% default
UPDATE public.system_settings
SET
  subscription_food_discount_percent = 10,
  subscription_delivery_discount_percent = 100
WHERE id = 1
  AND COALESCE(subscription_food_discount_percent, 40) >= 30;

NOTIFY pgrst, 'reload schema';

