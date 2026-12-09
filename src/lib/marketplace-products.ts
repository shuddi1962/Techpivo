// TechPivo Market storefront data (SERVER ONLY — uses the public client).
// Every product leaving this module is sanitized: neutral supplier label,
// cleaned copy, proxied images — no supplier internals ever reach the page.
import { createPublicClient } from "@/lib/supabase/server"
import { fetchWithTimeout } from "@/lib/fetch-timeout"
import { supplierDisplayName } from "@/lib/marketplace"
import { marketImage, cleanSupplierText } from "@/lib/marketplace-images"
import type { StoreProduct } from "@/lib/marketplace-catalog"
import type { MarketBanners } from "@/lib/marketplace-banners"

export type { StoreProduct } from "@/lib/marketplace-catalog"

interface RawProduct {
  id: string
  product_name: string
  product_description: string | null
  product_image_url: string | null
  original_price: number | null
  sale_price: number | null
  program_key: string | null
  is_featured: boolean
  stock: number | null
  clicks: number | null
  created_at: string | null
  category_slug: string | null
  subcategory_slug: string | null
  leaf_slug: string | null
}

const COLS =
  "id,product_name,product_description,product_image_url,original_price,sale_price,program_key,is_featured,stock,clicks,created_at,category_slug,subcategory_slug,leaf_slug"

function sanitize(p: RawProduct, rating: number, reviews: number): StoreProduct {
  return {
    id: p.id,
    product_name: cleanSupplierText(p.product_name) || p.product_name,
    product_description: cleanSupplierText(p.product_description),
    product_image_url: marketImage(p.product_image_url),
    original_price: p.original_price,
    sale_price: p.sale_price,
    program_key: supplierDisplayName(p.program_key),
    is_featured: !!p.is_featured,
    stock: p.stock,
    clicks: p.clicks,
    created_at: p.created_at,
    category_slug: p.category_slug,
    subcategory_slug: p.subcategory_slug,
    rating,
    reviews,
  }
}

export async function fetchStoreProducts(opts?: {
  slugs?: string[]
  /** Exact department slug — matches category_slug only (prevents leaks). */
  categorySlug?: string
  /** Exact subcategory slug — matches subcategory_slug only. */
  subcategorySlug?: string
  /** CJ leaf categories (third level) — the finest grain in the store. */
  leafSlugs?: string[]
  order?: "newest" | "popular"
  limit?: number
  timeoutMs?: number
}): Promise<StoreProduct[]> {
  const timeout = opts?.timeoutMs ?? 20000
  try {
    const supabase = createPublicClient()
    let q = supabase
      .from("affiliate_products")
      .select(COLS)
      .eq("is_active", true)
      // Out of stock = hidden store-wide (explicit 0 or less). NULL stock
      // means the supplier doesn't report availability and stays visible.
      .or("stock.is.null,stock.gt.0")

    // Department-level: match category_slug exactly to the dept slug.
    if (opts?.categorySlug) {
      q = q.eq("category_slug", opts.categorySlug)
    }
    // Subcategory-level: match subcategory_slug exactly.
    if (opts?.subcategorySlug) {
      q = q.eq("subcategory_slug", opts.subcategorySlug)
    }
    // Legacy slugs array (backward compat): match either field but only
    // against explicitly passed slugs — callers must ensure slugs belong
    // to the same department subtree to avoid cross-department leaks.
    if (opts?.slugs && opts.slugs.length > 0) {
      const list = opts.slugs.join(",")
      q = q.or(`category_slug.in.(${list}),subcategory_slug.in.(${list})`)
    }
    if (opts?.leafSlugs && opts.leafSlugs.length > 0) {
      q = q.in("leaf_slug", opts.leafSlugs.slice(0, 100))
    }
    if (opts?.order === "popular") q = q.order("clicks", { ascending: false, nullsFirst: false })
    else q = q.order("created_at", { ascending: false })
    q = q.limit(Math.min(opts?.limit ?? 100, 200))

  const [prodRes, revRes, invRes] = await Promise.all([
    fetchWithTimeout(Promise.resolve(q), timeout) as Promise<{ data: RawProduct[] | null; error: { message: string } | null } | null>,
    fetchWithTimeout(
      Promise.resolve(supabase.from("marketplace_reviews").select("product_id,rating").limit(2000)),
      timeout
    ) as Promise<{ data: Array<{ product_id: string; rating: number }> | null } | null>,
    // TechPivo-owned warehouse stock (fulfilment_type = inventory) sells on
    // the same shelves as the CJ catalogue (same category scoping).
    (() => {
      let invQ = supabase
        .from("marketplace_products")
        .select("id,name,description,main_image_url,compare_at_price_usd,sale_price_usd,is_featured,stock_quantity,created_at,category_slug,subcategory_slug")
        .eq("is_active", true)
        .eq("fulilment_type", "inventory")
        .gt("stock_quantity", 0)
      if (opts?.categorySlug) invQ = invQ.eq("category_slug", opts.categorySlug)
      if (opts?.subcategorySlug) invQ = invQ.eq("subcategory_slug", opts.subcategorySlug)
      if (opts?.slugs && opts.slugs.length > 0) {
        invQ = invQ.or(`category_slug.in.(${opts.slugs.join(",")}),subcategory_slug.in.(${opts.slugs.join(",")})`)
      }
      return fetchWithTimeout(
        Promise.resolve(invQ.order("created_at", { ascending: false }).limit(100)),
        timeout
      ) as Promise<{ data: Array<Record<string, unknown>> | null } | null>
    })(),
  ])
  // Never throw on a slow/unavailable database — render the page with an
  // honest empty state instead of the route error page.
  if (!prodRes || prodRes.error) return []
  const stats = new Map<string, { sum: number; n: number }>()
  for (const r of revRes?.data || []) {
    const cur = stats.get(r.product_id) || { sum: 0, n: 0 }
    cur.sum += Number(r.rating) || 0
    cur.n += 1
    stats.set(r.product_id, cur)
  }
  const out: StoreProduct[] = ((prodRes.data || []) as RawProduct[]).map((p) => {
    const st = stats.get(p.id)
    return sanitize(p, st && st.n > 0 ? st.sum / st.n : 0, st?.n ?? 0)
  })
  for (const r of invRes?.data || []) {
    const id = String(r.id || "")
    if (!id || out.some((p) => p.id === id)) continue
    const sale = Number(r.sale_price_usd ?? 0) || null
    const compare = Number(r.compare_at_price_usd ?? 0) || null
    out.push({
      id,
      product_name: String(r.name || "TechPivo product"),
      product_description: typeof r.description === "string" ? r.description : "",
      product_image_url: typeof r.main_image_url === "string" ? marketImage(r.main_image_url) : null,
      original_price: compare != null && sale != null && compare > sale ? compare : sale,
      sale_price: sale,
      program_key: "TechPivo Market",
      is_featured: !!r.is_featured,
      stock: Number(r.stock_quantity ?? 0),
      clicks: 0,
      created_at: String(r.created_at || ""),
      category_slug: (r.category_slug as string | null) ?? null,
      subcategory_slug: (r.subcategory_slug as string | null) ?? null,
      rating: 0,
      reviews: 0,
    })
  }
  return out
  } catch {
    // Client construction or network failure - same honest empty state
    // (never surface the route error page for a slow database).
    return []
  }
}

// Admin merchandising flags + store-wide sale-badge switch (public
// site_settings read). Never throws — pages fall back to defaults
// (sale badges on, no pins) instead.
export async function fetchMarketMerch(): Promise<{ merch: import("@/lib/marketplace-merch").MarketMerch; saleBadges: boolean }> {
  const { parseMarketMerch, parseMarketMerchGlobal } = await import("@/lib/marketplace-merch")
  try {
    const supabase = createPublicClient()
    const res = (await fetchWithTimeout(
      supabase.from("site_settings").select("value").eq("key", "marketplace_merch").maybeSingle(),
      8000
    )) as { data: { value?: unknown } | null } | null
    return { merch: parseMarketMerch(res?.data?.value), saleBadges: parseMarketMerchGlobal(res?.data?.value) }
  } catch {
    return { merch: {}, saleBadges: true }
  }
}

// Admin-custom storefront banners (public site_settings read). Never
// throws — pages fall back to EMPTY_BANNERS (gradient heroes) instead.
export async function fetchMarketBanners(): Promise<MarketBanners> {
  const { EMPTY_BANNERS, parseBanners } = await import("@/lib/marketplace-banners")
  try {
    const supabase = createPublicClient()
    const res = (await fetchWithTimeout(
      supabase.from("site_settings").select("value").eq("key", "marketplace_banners").maybeSingle(),
      8000
    )) as { data: { value?: unknown } | null } | null
    return parseBanners(res?.data?.value)
  } catch {
    return { ...EMPTY_BANNERS, departments: {} }
  }
}
