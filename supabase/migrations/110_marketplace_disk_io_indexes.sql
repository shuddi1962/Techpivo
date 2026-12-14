-- 110_marketplace_disk_io_indexes.sql
-- Supabase "Disk IO Budget" relief: turn the storefront's hottest seq scans
-- into index scans. Derived from the actual query shapes in
-- src/lib/marketplace-products.ts, src/app/api/marketplace/* and the admin
-- dashboards. Idempotent - safe to re-run. READ-ONLY impact: no data changes.
-- Apply AFTER 109_marketplace_stock_indexes.sql.

-- ---------------------------------------------------------------------------
-- marketplace_products (TechPivo inventory listings): every storefront fetch
-- filters is_active + fulilment_type='inventory', optionally by category or
-- subcategory, and orders by created_at DESC.
-- ---------------------------------------------------------------------------
create index if not exists idx_mp_inv_created
  on public.marketplace_products (is_active, fulilment_type, created_at desc);

create index if not exists idx_mp_inv_cat
  on public.marketplace_products (category_slug, is_active, fulilment_type, created_at desc);

create index if not exists idx_mp_inv_sub
  on public.marketplace_products (subcategory_slug, is_active, fulilment_type, created_at desc);

-- ---------------------------------------------------------------------------
-- marketplace_product_promos: deals/deals-page scans filter ends_at > now()
-- and order by pct; the rotation engine reads/writes by product_id + window.
-- ---------------------------------------------------------------------------
create index if not exists idx_mpp_ends_pct
  on public.marketplace_product_promos (ends_at, pct);

-- ---------------------------------------------------------------------------
-- marketplace_orders: tracking by order_id, webhook/verify by paystack
-- reference, customer history by email, admin lists by status.
-- ---------------------------------------------------------------------------
-- (skipped: marketplace_orders has no order_id column - the store identifies orders by id / paystack_reference / cj_order_ref)

create index if not exists idx_mo_paystack_reference
  on public.marketplace_orders (paystack_reference);

create index if not exists idx_mo_email_created
  on public.marketplace_orders (email, created_at desc);

create index if not exists idx_mo_status_created
  on public.marketplace_orders (status, created_at desc);

-- ---------------------------------------------------------------------------
-- analytics_events: dashboard aggregates scan by created_at ranges and by
-- event_name; article views join on post_id.
-- ---------------------------------------------------------------------------
create index if not exists idx_ae_created
  on public.analytics_events (created_at desc);

create index if not exists idx_ae_name_created
  on public.analytics_events (event_type, created_at desc);

create index if not exists idx_ae_post_created
  on public.analytics_events (post_id, created_at desc);

-- ---------------------------------------------------------------------------
-- posts: homepage/latest feeds filter status + order by published_at.
-- ---------------------------------------------------------------------------
create index if not exists idx_posts_status_published
  on public.posts (status, published_at desc);

-- ---------------------------------------------------------------------------
-- affiliate_products storefront pool: .eq(is_active).or(stock filter)
-- .order(is_featured desc, id asc|desc|created_at) LIMIT 120 - the homepage
-- and category windows walk this order, so an ordered composite lets the scan
-- stop after 120 matching rows instead of sorting the whole 32k table.
-- ---------------------------------------------------------------------------
create index if not exists idx_ap_active_featured_id
  on public.affiliate_products (is_active, is_featured desc, id);

-- Refresh planner statistics so the new indexes are used immediately.
analyze public.marketplace_products;
analyze public.marketplace_product_promos;
analyze public.marketplace_orders;
analyze public.analytics_events;
analyze public.affiliate_products;
analyze public.posts;
