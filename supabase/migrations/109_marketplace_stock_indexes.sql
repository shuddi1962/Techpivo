-- 109_marketplace_stock_indexes.sql
-- Stock filter has no index - every product query uses
-- `.eq("is_active", true).or("stock.is.null,stock.gt.0")` plus a category
-- slug equality. Composite indexes on (slug, is_active, stock) let Postgres
-- use an index scan instead of a seq scan + filter on the stock column.
-- Idempotent: safe to re-run.

create index if not exists idx_ap_cat_active_stock
  on public.affiliate_products (category_slug, is_active, stock);

create index if not exists idx_ap_sub_active_stock
  on public.affiliate_products (subcategory_slug, is_active, stock);

create index if not exists idx_ap_leaf_active_stock
  on public.affiliate_products (leaf_slug, is_active, stock);

-- Plain stock index for any future stock-only scans.
create index if not exists idx_ap_stock
  on public.affiliate_products (stock);
