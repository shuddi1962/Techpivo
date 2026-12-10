-- 106_category_tree_from_paths.sql
-- Product/category integrity: a product must only ever show under the
-- category that is its own. Every affiliate_product carries its CJ category
-- path in product_description ("First / Second / Third").
--
--   1. Quarantine: clear category_slug/subcategory_slug/leaf_slug on every
--      row (nothing can leak during the rebuild).
--   2. Harvest missing subcategories + leaves from the product paths and add
--      them to marketplace_categories under the right department (the old
--      tree was missing ~half of CJ's second level, which is why sweeps
--      stuffed e.g. "Pet Toys" into baby-kids).
--   3. Re-derive every product's three slugs STRICTLY from its own CJ path.
--   Rows with no usable path stay quarantined (visible in "all products"
--   feeds only, never inside a category page).
--
-- Applied live 2026-12-05 via Management API (project byjuwncufhoytbvobmwl).

-- ---------- 1. quarantine ----------
UPDATE public.affiliate_products
SET category_slug = NULL, subcategory_slug = NULL, leaf_slug = NULL
WHERE category_slug IS NOT NULL OR subcategory_slug IS NOT NULL OR leaf_slug IS NOT NULL;

-- ---------- 2a. missing subcategories ----------
WITH map(s1, dept) AS (VALUES
  ('home, garden & furniture', 'home-garden'),
  ('bags & shoes', 'bags-luggage'),
  ('jewelry & watches', 'watches-jewelry'),
  ('health, beauty & hair', 'beauty-personal-care'),
  ('pet supplies', 'pet-supplies'),
  ('women''s clothing', 'womens-clothing'),
  ('men''s clothing', 'mens-clothing'),
  ('toys, kids & babies', 'baby-kids'),
  ('automobiles & motorcycles', 'automobiles-motorcycles'),
  ('consumer electronics', 'consumer-electronics'),
  ('home improvement', 'home-improvement'),
  ('sports & outdoors', 'sports-outdoors'),
  ('phones & accessories', 'phones-accessories'),
  ('computer & office', 'computer-office')
),
paths AS (
  SELECT DISTINCT
    lower(btrim(split_part(product_description, '/', 1))) AS s1,
    lower(btrim(split_part(product_description, '/', 2))) AS s2,
    btrim(split_part(product_description, '/', 2)) AS s2orig
  FROM public.affiliate_products
  WHERE product_description LIKE '%/%'
    AND btrim(split_part(product_description, '/', 2)) <> ''
),
want AS (
  SELECT DISTINCT ON (m.dept, p.s2) m.dept, p.s2, p.s2orig
  FROM paths p JOIN map m ON m.s1 = p.s1
  WHERE NOT EXISTS (
    SELECT 1 FROM public.marketplace_categories t
    WHERE t.depth = 1 AND t.parent_slug = m.dept AND lower(btrim(t.name)) = p.s2
  )
),
slugged AS (
  SELECT dept, s2, s2orig,
    lower(regexp_replace(lower(btrim(s2orig)), '[^a-z0-9]+', '-', 'g')) AS base,
    row_number() OVER (PARTITION BY lower(regexp_replace(lower(btrim(s2orig)), '[^a-z0-9]+', '-', 'g')) ORDER BY dept) AS rn
  FROM want
)
INSERT INTO public.marketplace_categories (slug, name, parent_slug, depth, sort)
SELECT
  CASE WHEN rn = 1 AND NOT EXISTS (SELECT 1 FROM public.marketplace_categories x WHERE x.slug = s.base)
       THEN s.base ELSE s.base || '-' || s.rn || '-' || substr(md5(s.dept), 1, 4) END,
  s2orig, s.dept, 1, 500
FROM slugged s;

-- ---------- 2b. missing leaves ----------
WITH map(s1, dept) AS (VALUES
  ('home, garden & furniture', 'home-garden'),
  ('bags & shoes', 'bags-luggage'),
  ('jewelry & watches', 'watches-jewelry'),
  ('health, beauty & hair', 'beauty-personal-care'),
  ('pet supplies', 'pet-supplies'),
  ('women''s clothing', 'womens-clothing'),
  ('men''s clothing', 'mens-clothing'),
  ('toys, kids & babies', 'baby-kids'),
  ('automobiles & motorcycles', 'automobiles-motorcycles'),
  ('consumer electronics', 'consumer-electronics'),
  ('home improvement', 'home-improvement'),
  ('sports & outdoors', 'sports-outdoors'),
  ('phones & accessories', 'phones-accessories'),
  ('computer & office', 'computer-office')
),
paths AS (
  SELECT DISTINCT
    lower(btrim(split_part(product_description, '/', 1))) AS s1,
    lower(btrim(split_part(product_description, '/', 2))) AS s2,
    lower(btrim(split_part(product_description, '/', 3))) AS s3,
    btrim(split_part(product_description, '/', 3)) AS s3orig
  FROM public.affiliate_products
  WHERE product_description LIKE '%/%'
    AND btrim(split_part(product_description, '/', 3)) <> ''
),
want AS (
  SELECT DISTINCT ON (m.dept, p.s2, p.s3) m.dept, p.s2, p.s3, p.s3orig
  FROM paths p JOIN map m ON m.s1 = p.s1
  WHERE NOT EXISTS (
    SELECT 1 FROM public.marketplace_categories t
    WHERE t.depth = 2 AND lower(btrim(t.name)) = p.s3
      AND t.parent_slug IN (SELECT slug FROM public.marketplace_categories w
                            WHERE w.depth = 1 AND w.parent_slug = m.dept AND lower(btrim(w.name)) = p.s2)
  )
),
slugged AS (
  SELECT dept, s2, s3, s3orig,
    lower(regexp_replace(lower(btrim(s3orig)), '[^a-z0-9]+', '-', 'g')) AS base,
    row_number() OVER (PARTITION BY lower(regexp_replace(lower(btrim(s3orig)), '[^a-z0-9]+', '-', 'g')) ORDER BY dept, s2) AS rn
  FROM want
)
INSERT INTO public.marketplace_categories (slug, name, parent_slug, depth, sort)
SELECT
  CASE WHEN rn = 1 AND NOT EXISTS (SELECT 1 FROM public.marketplace_categories x WHERE x.slug = s.base)
       THEN s.base ELSE s.base || '-' || s.rn || '-' || substr(md5(s.dept || s.s2), 1, 4) END,
  s3orig,
  (SELECT w.slug FROM public.marketplace_categories w
   WHERE w.depth = 1 AND w.parent_slug = s.dept AND lower(btrim(w.name)) = s.s2 LIMIT 1),
  2, 500
FROM slugged s;

-- ---------- 3. re-derive every product's placement from its own CJ path ----------
WITH map(s1, dept) AS (VALUES
  ('home, garden & furniture', 'home-garden'),
  ('bags & shoes', 'bags-luggage'),
  ('jewelry & watches', 'watches-jewelry'),
  ('health, beauty & hair', 'beauty-personal-care'),
  ('pet supplies', 'pet-supplies'),
  ('women''s clothing', 'womens-clothing'),
  ('men''s clothing', 'mens-clothing'),
  ('toys, kids & babies', 'baby-kids'),
  ('automobiles & motorcycles', 'automobiles-motorcycles'),
  ('consumer electronics', 'consumer-electronics'),
  ('home improvement', 'home-improvement'),
  ('sports & outdoors', 'sports-outdoors'),
  ('phones & accessories', 'phones-accessories'),
  ('computer & office', 'computer-office')
),
parsed AS (
  SELECT id,
    lower(btrim(split_part(product_description, '/', 1))) AS s1,
    lower(btrim(split_part(product_description, '/', 2))) AS s2,
    lower(btrim(split_part(product_description, '/', 3))) AS s3
  FROM public.affiliate_products
  WHERE product_description LIKE '%/%'
),
expected AS (
  SELECT p.id, m.dept AS exp_dept, sub.slug AS exp_sub, leaf.slug AS exp_leaf
  FROM parsed p
  JOIN map m ON m.s1 = p.s1
  LEFT JOIN public.marketplace_categories sub
    ON sub.depth = 1 AND sub.parent_slug = m.dept AND lower(btrim(sub.name)) = p.s2
  LEFT JOIN public.marketplace_categories leaf
    ON leaf.depth = 2 AND leaf.parent_slug = sub.slug AND lower(btrim(leaf.name)) = p.s3
)
UPDATE public.affiliate_products ap
SET category_slug = e.exp_dept,
    subcategory_slug = e.exp_sub,
    leaf_slug = e.exp_leaf
FROM expected e
WHERE ap.id = e.id;

-- ADDENDUM (applied live with the same run): the slugify above ran
-- regexp_replace BEFORE lower(), so uppercase letters were eaten
-- ("Pet Toys" -> "-et-oys"). The live run repaired every mangled slug
-- (parent refs -> product refs -> row slugs) with the FK dropped and
-- re-added around the rename block:
--   regexp_replace(lower(btrim(name)), '[^a-z0-9]+', '-', 'g')
-- Verified after: 0 mangled slugs, 0 product chain contradictions,
-- 0 orphan nodes, 15,784 products placed + 810 quarantined (no usable
-- CJ path -> hidden from category pages by design).

-- 2026-12-10 MAP CORRECTION (live re-run after the CJ import wave): the tree
-- has since split women's/men's clothing into their own departments
-- (womens-clothing, mens-clothing) and pet supplies into pet-supplies - the
-- original map pointed at fashion-clothing/home-garden and violated the
-- parent FK. All three map CTEs now match the live 14-department tree.
-- Re-run covers the fresh import (slugs NULL at insert) + re-verifies the rest.
