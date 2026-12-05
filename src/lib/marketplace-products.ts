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
  /**
   * STRICT category scoping (preferred): a product is returned only when its
   * own category column equals the requested node — a product can never show
   * under a category that is not its own.
   */
  categorySlug?: string
  subcategorySlug?: string
  leafSlug?: string
  /** Mixed feeds only (shop page): OR over category/subcategory columns. */
  slugs?: string[]
  /** CJ leaf categories (third level) — the finest grain in the store. */
  leafSlugs?: string[]
  order?: "newest" | "popular"
  limit?: number
  timeoutMs?: number
  /** Skip rows (10-minute rotation window over the category). */
  offset?: number
}): Promise<StoreProduct[]> {
  const timeout = opts?.timeoutMs ?? 20000
  try {
    const supabase = createPublicClient()
    let q = supabase.from("affiliate_products").select(COLS).eq("is_active", true)
  if (opts?.categorySlug) q = q.eq("category_slug", opts.categorySlug)
  if (opts?.subcategorySlug) q = q.eq("subcategory_slug", opts.subcategorySlug)
  if (opts?.leafSlug) q = q.eq("leaf_slug", opts.leafSlug)
  if (opts?.slugs && opts.slugs.length > 0 && !opts?.categorySlug && !opts?.subcategorySlug) {
    const list = opts.slugs.join(",")
    q = q.or(`category_slug.in.(${list}),subcategory_slug.in.(${list})`)
  }
  if (opts?.leafSlugs && opts.leafSlugs.length > 0 && !opts?.leafSlug) {
    q = q.in("leaf_slug", opts.leafSlugs.slice(0, 100))
  }
  if (opts?.order === "popular") q = q.order("clicks", { ascending: false, nullsFirst: false })
  else q = q.order("created_at", { ascending: false })
  if (opts?.offset && opts.offset > 0) q = q.range(opts.offset, opts.offset + Math.min(opts?.limit ?? 100, 200) - 1)
  else q = q.limit(Math.min(opts?.limit ?? 100, 200))

  const [prodRes, revRes] = await Promise.all([
    fetchWithTimeout(Promise.resolve(q), timeout) as Promise<{ data: RawProduct[] | null; error: { message: string } | null } | null>,
    fetchWithTimeout(
      Promise.resolve(supabase.from("marketplace_reviews").select("product_id,rating").limit(2000)),
      timeout
    ) as Promise<{ data: Array<{ product_id: string; rating: number }> | null } | null>,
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
    return ((prodRes.data || []) as RawProduct[]).map((p) => {
      const st = stats.get(p.id)
      return sanitize(p, st && st.n > 0 ? st.sum / st.n : 0, st?.n ?? 0)
    })
  } catch {
    // Client construction or network failure - same honest empty state
    // (never surface the route error page for a slow database).
    return []
  }
}

/** 10-minute deterministic rotation bucket (shared with the client rails). */
export function serverRotationBucket(): number {
  return Math.floor(Date.now() / 600_000)
}

/**
 * Rotating category window: every 10 minutes the page walks one window
 * further through its own category so returning visitors never see the same
 * head of the catalogue twice. STRICTLY scoped — only the category's own
 * products are ever fetched.
 */
export async function fetchCategoryWindow(opts: {
  categorySlug?: string
  subcategorySlug?: string
  leafSlug?: string
  limit?: number
  order?: "newest" | "popular"
}): Promise<StoreProduct[]> {
  const limit = Math.min(opts.limit ?? 150, 200)
  try {
    const supabase = createPublicClient()
    let head = supabase
      .from("affiliate_products")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true)
    if (opts.categorySlug) head = head.eq("category_slug", opts.categorySlug)
    if (opts.subcategorySlug) head = head.eq("subcategory_slug", opts.subcategorySlug)
    if (opts.leafSlug) head = head.eq("leaf_slug", opts.leafSlug)
    const countRes = (await fetchWithTimeout(Promise.resolve(head), 8000)) as
      | { count: number | null }
      | null
    const total = countRes?.count ?? 0
    const maxOffset = Math.max(0, total - limit)
    const step = limit
    const windows = Math.max(1, Math.floor(maxOffset / step) + 1)
    const offset = maxOffset > 0 ? (serverRotationBucket() % windows) * step : 0
    return await fetchStoreProducts({
      categorySlug: opts.categorySlug,
      subcategorySlug: opts.subcategorySlug,
      leafSlug: opts.leafSlug,
      order: opts.order,
      limit,
      offset,
    })
  } catch {
    return []
  }
}

/**
 * Mixed-category feed for the shop page: a balanced slice from EVERY
 * department (round-robin interleave), re-dealt every 10 minutes. No single
 * department can dominate the page.
 */
export async function fetchMixedWindow(deptSlugs: string[], perDept = 12): Promise<StoreProduct[]> {
  if (!deptSlugs.length) return []
  const bucket = serverRotationBucket()
  const slices = await Promise.all(
    deptSlugs.map((slug) =>
      fetchCategoryWindow({ categorySlug: slug, limit: perDept, order: "newest" }).catch(() => [] as StoreProduct[])
    )
  )
  const queues = slices.map((s) => [...s])
  const out: StoreProduct[] = []
  while (out.length < deptSlugs.length * perDept) {
    let added = false
    for (const q of queues) {
      const item = q.shift()
      if (item) {
        out.push(item)
        added = true
      }
    }
    if (!added) break
  }
  // Light shuffle keyed on the bucket so the interleave order itself rotates.
  for (let i = out.length - 1; i > 0; i--) {
    const j = (bucket * 31 + i * 7) % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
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
