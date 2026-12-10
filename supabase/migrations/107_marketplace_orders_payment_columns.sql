-- Adaptive-charge payment columns for marketplace_orders.
--
-- The gateway CHARGE currency is adaptive (NGN by default - this store's
-- Flutterwave account charges NGN natively; USD charges need international
-- payments enabled). Admin ▸ Marketplace ▸ Payments ▸ "Checkout currency"
-- (site_settings marketplace_currency_settings.checkout) or the
-- FLUTTERWAVE_CURRENCY env configures it.
--
--   payment_currency   = the currency the gateway charges (NGN / USD / ...)
--   payment_amount_usd = the CHARGE AMOUNT in `payment_currency` (the
--                        gateway's `amount`) - kept under the historic name
--                        because older reports read it as "the paid amount".
--
-- The checkout route probes for these columns and strips them from the
-- INSERT when missing, so this migration is safe to apply whenever convenient
-- - applying it simply starts persisting the charge-currency record.
-- Idempotent: safe to re-run.

alter table if exists public.marketplace_orders
  add column if not exists payment_currency text not null default 'NGN';

alter table if exists public.marketplace_orders
  add column if not exists payment_amount_usd numeric;

comment on column public.marketplace_orders.payment_currency is
  'Currency the payment gateway charged in (adaptive; NGN default).';
comment on column public.marketplace_orders.payment_amount_usd is
  'Charge amount in payment_currency units (the gateway `amount`).';
