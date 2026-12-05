-- 105_marketplace_speed_integrity.sql
-- Marketplace speed + integrity round (applied live 2026-12-05 via Management API
-- against project byjuwncufhoytbvobmwl — the project was migrated from
-- xkhvojjogoeuvrifekwr; .env.local + production both serve the new ref).
--
-- 1. Migration 099 remainder: unique index on cj_pid (a CJ product can only be
--    in the store once) + leaf_slug index. Pre-dedupe keeps re-runs safe.
-- 2. Category SEO columns (the category-SEO migration that never landed) —
--    marketplace-category-db.ts probes for these via hasCategorySeoColumns().
-- 3. Speed indexes for the storefront hot paths (category/shop/home reads).
-- 4. Integrity: every product's category_slug is forced to the parent of its
--    subcategory so a product can never appear under a department that is not
--    its own.

-- 1. cj_pid uniqueness + leaf lookup
DELETE FROM public.affiliate_products a
USING public.affiliate_products b
WHERE a.cj_pid = b.cj_pid AND a.cj_pid IS NOT NULL AND a.id > b.id;

CREATE UNIQUE INDEX IF NOT EXISTS affiliate_products_cj_pid_key
  ON public.affiliate_products (cj_pid) WHERE cj_pid IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_affiliate_products_leaf_slug
  ON public.affiliate_products (leaf_slug);

-- 2. category SEO columns (safe to re-run)
ALTER TABLE public.marketplace_categories ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public.marketplace_categories ADD COLUMN IF NOT EXISTS meta_title text;
ALTER TABLE public.marketplace_categories ADD COLUMN IF NOT EXISTS meta_description text;

-- 3. speed indexes
CREATE INDEX IF NOT EXISTS idx_ap_cat_active ON public.affiliate_products (category_slug, is_active);
CREATE INDEX IF NOT EXISTS idx_ap_sub_active ON public.affiliate_products (subcategory_slug, is_active);
CREATE INDEX IF NOT EXISTS idx_ap_leaf_active ON public.affiliate_products (leaf_slug, is_active);
CREATE INDEX IF NOT EXISTS idx_ap_active_created ON public.affiliate_products (is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ap_active_clicks ON public.affiliate_products (is_active, clicks DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_reviews_product ON public.marketplace_reviews (product_id);

-- 4. category integrity: subcategory's parent department wins
UPDATE public.affiliate_products ap
SET category_slug = mc.parent_slug
FROM public.marketplace_categories mc
WHERE mc.slug = ap.subcategory_slug
  AND mc.depth = 1
  AND mc.parent_slug IS NOT NULL
  AND ap.category_slug IS DISTINCT FROM mc.parent_slug;
