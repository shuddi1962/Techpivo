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
  /** Exact department slug - matches category_slug only (prevents leaks). */
  categorySlug?: string
  /** Exact subcategory slug - matches subcategory_slug only. */
  subcategorySlug?: string
  /** CJ leaf categories (third level) - the finest grain in the store. */
  leafSlugs?: string[]
  order?: "newest" | "popular"
  limit?: number
  timeoutMs?: number
  /** Rotate the window every 10 minutes so repeat visitors don't see the
   *  same slice of the catalogue over and over (default ON). */
  rotate?: boolean
}): Promise<StoreProduct[]> {
  const timeout = opts?.timeoutMs ?? 8000
  const rotate = opts?.rotate !== false
  // 10-minute rotation bucket: the same page shows a different window of the
  // catalogue each bucket (order changes -> different slice).
  const bucket = Math.floor(Date.now() / 600000)
  const attempt = async (): Promise<StoreProduct[]> => {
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
    // against explicitly passed slugs - callers must ensure slugs belong
    // to the same department subtree to avoid cross-department leaks.
    if (opts?.slugs && opts.slugs.length > 0) {
      const list = opts.slugs.join(",")
      q = q.or(`category_slug.in.(${list}),subcategory_slug.in.(${list})`)
    }
    if (opts?.leafSlugs && opts.leafSlugs.length > 0) {
      q = q.in("leaf_slug", opts.leafSlugs.slice(0, 100))
    }
    // Rotating order: the 10-min bucket picks the sort, so each window is a
    // different slice of the category (newest -> most clicked -> a stable
    // uuid-ordered spread -> newest...). Stable within a bucket.
    if (opts?.order === "popular" || (rotate && bucket % 3 === 1)) {
      q = q.order("clicks", { ascending: false, nullsFirst: false })
    } else if (rotate && bucket % 3 === 2) {
      q = q.order("id", { ascending: bucket % 2 === 0 })
    } else {
      q = q.order("created_at", { ascending: false })
    }
    q = q.limit(Math.min(opts?.limit ?? 100, 200))

    // Products + inventory in parallel (independent of each other).
    const [prodRes, invRes] = await Promise.all([
      fetchWithTimeout(Promise.resolve(q), timeout) as Promise<{ data: RawProduct[] | null; error: { message: string } | null } | null>,
      // TechPivo-owned warehouse stock (fulfilment_type = inventory) sells on
      // the same shelves as the CJ catalogue (same category scoping).
      // Inventory rows carry NO leaf_slug: on a leaf-scoped fetch they can
      // never be proven to belong to that leaf, so they are excluded there
      // (they still sell on department + subcategory shelves) — otherwise
      // every inventory product leaked onto every leaf category page.
      (() => {
        const leafScoped =
          !!opts?.leafSlugs?.length &&
          !opts?.categorySlug &&
          !opts?.subcategorySlug &&
          !(opts?.slugs && opts.slugs.length > 0)
        if (leafScoped) {
          return Promise.resolve({ data: [] }) as Promise<{ data: Array<Record<string, unknown>> | null } | null>
        }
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
    const products = (prodRes.data || []) as RawProduct[]

    // Reviews only for the products we actually return (tiny IN query
    // instead of fetching 2000+ rows every call).
    const stats = new Map<string, { sum: number; n: number }>()
    if (products.length > 0) {
      const ids = products.map((p) => p.id)
      const revRes = await fetchWithTimeout(
        Promise.resolve(
          supabase.from("marketplace_reviews").select("product_id,rating").in("product_id", ids),
        ),
        timeout
      ) as { data: Array<{ product_id: string; rating: number }> | null } | null
      for (const r of revRes?.data || []) {
        const cur = stats.get(r.product_id) || { sum: 0, n: 0 }
        cur.sum += Number(r.rating) || 0
        cur.n += 1
        stats.set(r.product_id, cur)
      }
    }

    const out: StoreProduct[] = products.map((p) => {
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
  }

  // Retry once on failure OR a suspiciously empty result - a single slow
  // query must not bake an empty page into the ISR cache ("no products on
  // this department"). Only a genuinely empty category returns [] twice.
  try {
    const first = await attempt()
    if (first.length > 0) return first
    return await attempt()
  } catch {
    // Client construction or network failure - same honest empty state
    // (never surface the route error page for a slow database).
    return []
  }
}

export type SectionKey = "shop" | "new" | "best" | "deals"

/** Deterministic 5-minute rotation bucket - matches the shelf pages'
 *  `revalidate = 300` so every ISR regeneration deals a fresh, still-
 *  cacheable product set. Every visitor inside a window sees the same set. */
function sectionBucket(): number {
  return Math.floor(Date.now() / 300_000)
}

function discountOfRaw(p: { sale_price: number | null; original_price: number | null }): number {
  const sale = Number(p.sale_price ?? 0)
  const old = Number(p.original_price ?? 0)
  return old > sale && sale > 0 ? Math.round((1 - sale / old) * 100) : 0
}

/** Category-balanced, rotating product window for the shelf pages
 *  (Shop / New Arrivals / Best Sellers / Deals). Each section draws from a
 *  DISTINCT basis so the four pages never show the same lineup, every
 *  department contributes (never one import batch's category cluster), and
 *  the set re-deals every 10 minutes. Never throws - empty state instead. */
export async function fetchSectionWindow(opts: {
  section: SectionKey
  limit?: number
  timeoutMs?: number
}): Promise<StoreProduct[]> {
  const limit = Math.min(Math.max(opts?.limit ?? 60, 12), 200)
  const timeout = opts?.timeoutMs ?? 20000
  const bucket = sectionBucket()
  try {
    const supabase = createPublicClient()

    const attachStats = async (rows: RawProduct[]): Promise<StoreProduct[]> => {
      // Scope the review fetch to the rows being rendered (was an unscoped
      // 2,000-row scan on every shelf render).
      const ids = rows.map((p) => p.id).filter(Boolean)
      const revRes = ids.length
        ? await fetchWithTimeout(
            Promise.resolve(
              supabase.from("marketplace_reviews").select("product_id,rating").in("product_id", ids)
            ),
            timeout
          )
        : null
      const revData = (revRes as { data: Array<{ product_id: string; rating: number }> | null } | null)?.data
      const stats = new Map<string, { sum: number; n: number }>()
      for (const r of revData || []) {
        const cur = stats.get(r.product_id) || { sum: 0, n: 0 }
        cur.sum += Number(r.rating) || 0
        cur.n += 1
        stats.set(r.product_id, cur)
      }
      return rows.map((p) => {
        const st = stats.get(p.id)
        return sanitize(p, st && st.n > 0 ? st.sum / st.n : 0, st?.n ?? 0)
      })
    }

    // ---- DEALS: the live promo rotation is the exact discounted set ----
    if (opts.section === "deals") {
      const nowIso = new Date().toISOString()
      const promoRes = (await fetchWithTimeout(
        Promise.resolve(
          supabase.from("marketplace_product_promos").select("product_id,pct").gt("ends_at", nowIso).order("pct", { ascending: false }).limit(200)
        ),
        timeout
      )) as { data: Array<{ product_id: string; pct: number }> | null } | null
      const promoRows = promoRes?.data || []
      const ids = promoRows.map((r: { product_id: string }) => String(r.product_id))
      const pctById = new Map<string, number>(
        promoRows.map((r: { product_id: string; pct: number }): [string, number] => [String(r.product_id), Number(r.pct) || 0])
      )
      const rows: RawProduct[] = []
      for (let i = 0; i < ids.length && rows.length < limit * 3; i += 100) {
        const chunk = ids.slice(i, i + 100)
        const res = await fetchWithTimeout(
          Promise.resolve(
            supabase.from("affiliate_products").select(COLS).in("id", chunk).eq("is_active", true).or("stock.is.null,stock.gt.0")
          ),
          timeout
        ) as { data: RawProduct[] | null } | null
        rows.push(...(res?.data || []))
      }
      // Organic markdowns (original > sale) top up when the rotation is thin.
      if (rows.length < limit) {
        const extra = await fetchWithTimeout(
          Promise.resolve(
            supabase.from("affiliate_products").select(COLS).eq("is_active", true).or("stock.is.null,stock.gt.0").order("clicks", { ascending: false, nullsFirst: false }).limit(300)
          ),
          timeout
        ) as { data: RawProduct[] | null } | null
        const seen = new Set(rows.map((r) => r.id))
        for (const p of extra?.data || []) {
          if (!seen.has(p.id) && discountOfRaw(p) > 0) {
            rows.push(p)
            seen.add(p.id)
          }
        }
      }
      // Score: discount depth (promo pct wins) + real popularity.
      const score = (p: RawProduct) =>
        (pctById.get(String(p.id)) || discountOfRaw(p)) * 2 + Math.min(15, (Number(p.clicks) || 0) / 60)
      rows.sort((a, b) => score(b) - score(a))
      // Category balance + 10-minute rotation.
      const byDept = new Map<string, RawProduct[]>()
      for (const p of rows) {
        const k = p.category_slug || "_mixed"
        const list = byDept.get(k) || []
        list.push(p)
        byDept.set(k, list)
      }
      const perDept = Math.max(2, Math.ceil(limit / Math.max(1, byDept.size)))
      const picked: RawProduct[] = []
      const deptKeys = [...byDept.keys()].sort()
      let round = 0
      while (picked.length < limit && round < perDept) {
        for (const k of deptKeys) {
          const list = byDept.get(k) || []
          if (!list.length) continue
          const item = list[(bucket + round) % list.length]
          if (item && !picked.includes(item)) picked.push(item)
          if (picked.length >= limit) break
        }
        round++
      }
      return attachStats(picked.slice(0, limit))
    }

    // ---- SHOP / NEW / BEST: per-department balanced windows ----
    const deptRes = (await fetchWithTimeout(
      Promise.resolve(supabase.from("marketplace_categories").select("slug").eq("depth", 0).order("sort").limit(30)),
      timeout
    )) as { data: Array<{ slug: string }> | null } | null
    const depts = (deptRes?.data || []).map((d: { slug: string }) => String(d.slug)).filter(Boolean)
    if (depts.length === 0) return fetchStoreProducts({ limit, timeoutMs: timeout })

    const perDept = Math.ceil(limit / depts.length) + 2
    const order = opts.section === "new" ? "newest" : "popular"
    const pulls = depts.map((slug: string, i: number) => {
      let q = supabase
        .from("affiliate_products")
        .select(COLS)
        .eq("is_active", true)
        .or("stock.is.null,stock.gt.0")
        .eq("category_slug", slug)
      q = order === "popular" ? q.order("clicks", { ascending: false, nullsFirst: false }) : q.order("created_at", { ascending: false })
      // Deterministic per-bucket jitter: rotation without randomness at render.
      const offset = (bucket * 7 + i * 13) % 24
      return fetchWithTimeout(Promise.resolve(q.range(offset, offset + perDept - 1)), timeout) as Promise<{
        data: RawProduct[] | null
      } | null>
    })
    const pulled = await Promise.all(pulls)
    const pools = pulled.map((r) => r?.data || [])

    // Round-robin interleave - every department contributes before any
    // department gets a second slot (kills the "one category cluster" look).
    const out: RawProduct[] = []
    const seen = new Set<string>()
    const maxLen = Math.max(...pools.map((p) => p.length), 0)
    for (let row = 0; row < maxLen && out.length < limit; row++) {
      for (let d = 0; d < pools.length && out.length < limit; d++) {
        const item = pools[d][row]
        if (item && !seen.has(item.id)) {
          seen.add(item.id)
          out.push(item)
        }
      }
    }
    return attachStats(out)
  } catch {
    return []
  }
}

// Admin merchandising flags + store-wide sale-badge switch (public
// site_settings read). Never throws - pages fall back to defaults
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
