-- 108_marketplace_product_promos.sql
-- Auto-promo rotation: real margin-safe price cuts with a restore record.
-- One row per applied promotion: base_price (pre-promo sale_price) is
-- restored when the window ends. Idempotent: safe to re-run.

create table if not exists public.marketplace_product_promos (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null,
  base_price numeric not null,
  base_original_price numeric,
  promo_price numeric not null,
  pct integer not null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_mpp_product on public.marketplace_product_promos (product_id);
create index if not exists idx_mpp_window on public.marketplace_product_promos (ends_at);

alter table public.marketplace_product_promos enable row level security;

drop policy if exists "Public can view product promos" on public.marketplace_product_promos;
create policy "Public can view product promos"
  on public.marketplace_product_promos for select
  using (true);

drop policy if exists "Admins can manage product promos" on public.marketplace_product_promos;
create policy "Admins can manage product promos"
  on public.marketplace_product_promos for all
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- Set-based apply/restore (2026-12-10): the JS rotation originally issued one
-- UPDATE per product (6,400 round-trips - minutes). One SECURITY DEFINER RPC
-- now applies the whole rotation atomically from a JSON payload:
--   { restore: [{id, product_id, base_price, base_original_price}],
--     apply:   [{product_id, base_price, base_original_price, promo_price, pct}],
--     ends_at: iso }
create or replace function public.marketplace_apply_product_promos(p_payload jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer := 0;
begin
  -- 1. restore ended promos to their pre-promo prices, then drop the records
  update public.affiliate_products ap
  set sale_price = r.base_price,
      original_price = coalesce(r.base_original_price, r.base_price)
  from jsonb_to_recordset(coalesce(p_payload -> 'restore', '[]'::jsonb)) as r(id uuid, product_id uuid, base_price numeric, base_original_price numeric)
  where ap.id = r.product_id;

  delete from public.marketplace_product_promos m
  using jsonb_to_recordset(coalesce(p_payload -> 'restore', '[]'::jsonb)) as r(id uuid)
  where m.id = r.id;

  -- 2. record + apply the fresh varied discounts
  insert into public.marketplace_product_promos (product_id, base_price, base_original_price, promo_price, pct, ends_at)
  select r.product_id, r.base_price, r.base_original_price, r.promo_price, r.pct,
         (p_payload ->> 'ends_at')::timestamptz
  from jsonb_to_recordset(coalesce(p_payload -> 'apply', '[]'::jsonb)) as r(product_id uuid, base_price numeric, base_original_price numeric, promo_price numeric, pct integer);

  update public.affiliate_products ap
  set sale_price = r.promo_price,
      original_price = r.base_price
  from jsonb_to_recordset(coalesce(p_payload -> 'apply', '[]'::jsonb)) as r(product_id uuid, base_price numeric, promo_price numeric)
  where ap.id = r.product_id;
  get diagnostics n = row_count;

  return n;
end
$$;

revoke execute on function public.marketplace_apply_product_promos(jsonb) from public, anon, authenticated;
grant execute on function public.marketplace_apply_product_promos(jsonb) to service_role;
