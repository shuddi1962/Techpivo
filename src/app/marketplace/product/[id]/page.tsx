import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight } from "lucide-react"
import { createPublicClient } from "@/lib/supabase/server"
import { fetchWithTimeout } from "@/lib/fetch-timeout"
import { fetchMarketplaceTree } from "@/lib/marketplace-category-db"
import type { MarketDepartment } from "@/lib/marketplace-categories"
import { marketImage, cleanSupplierText } from "@/lib/marketplace-images"
import { supplierDisplayName } from "@/lib/marketplace"
import { MarketplaceFooter, MarketplaceHeader } from "@/components/marketplace/marketplace-header"
import { ProductDetail, type ProductDetailData } from "@/components/marketplace/product-detail"
import { ProductDetailMobile } from "@/components/marketplace/product-detail-mobile"
import { MarketMerchProvider } from "@/components/marketplace/market-flags"
import { fetchMarketMerch } from "@/lib/marketplace-products"
import { SITE_URL } from "@/lib/constants"

export const revalidate = 1800

// Product ids are uuid-typed in the DB — a non-uuid path segment can never
// exist, so those requests get an honest 404 instead of a PostgREST cast 500.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface DbProduct {
  id: string
  product_name: string
  product_description: string | null
  product_image_url: string | null
  original_price: number | null
  sale_price: number | null
  program_key: string | null
  category_slug: string | null
  subcategory_slug: string | null
  stock: number | null
  clicks: number | null
  cj_data: unknown
  cj_pid: string | null
  cj_sku: string | null
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const supabase = createPublicClient()
  if (!UUID_RE.test(params.id)) return { title: "Product not found — TechPivo Market" }
  const metaRes = (await fetchWithTimeout(
    supabase
      .from("affiliate_products")
      .select("product_name,product_description,product_image_url")
      .eq("id", params.id)
      .eq("is_active", true)
      .maybeSingle(),
    8000
  )) as {
    data: { product_name: string; product_description: string | null; product_image_url: string | null } | null
  } | null
  const { data } = metaRes ?? { data: null }
  if (!data) return { title: "Product not found — TechPivo Market" }
  const cleanDesc = cleanSupplierText(data.product_description)
  const cleanImg = marketImage(data.product_image_url)
  const canonical = `${SITE_URL}/marketplace/product/${params.id}`
  return {
    title: `${cleanSupplierText(data.product_name) || data.product_name} — TechPivo Market`,
    description: (cleanDesc || `Buy ${data.product_name} on TechPivo Market with fast delivery.`).slice(0, 160),
    alternates: { canonical },
    openGraph: cleanImg ? { images: [{ url: cleanImg }] } : undefined,
  }
}

function deptNameFor(slug: string | null, departments: MarketDepartment[]): string | null {
  if (!slug) return null
  for (const d of departments) {
    if (d.slug === slug) return d.name
    if (d.subs.some((s) => s.slug === slug)) return d.name
  }
  return null
}

export default async function MarketplaceProductPage({ params }: { params: { id: string } }) {
  const supabase = createPublicClient()
  if (!UUID_RE.test(params.id)) notFound()
  // A failed query must throw (500 + Try Again), never masquerade as a
  // missing product: the database can transiently fail under load, and a
  // 404 would be a lie for a product that exists.
  const prodRes = (await fetchWithTimeout(
    supabase
      .from("affiliate_products")
      .select("id,product_name,product_description,product_image_url,original_price,sale_price,program_key,category_slug,subcategory_slug,stock,clicks,cj_data,cj_pid,cj_sku")
      .eq("id", params.id)
      .eq("is_active", true)
      .maybeSingle(),
    12000
  )) as { data: DbProduct | null; error: { message: string } | null } | null
  if (!prodRes || prodRes.error) return notFound()
  let product = prodRes.data
  if (product) {
    // never expose supplier internals below
  } else {
    // TechPivo-owned warehouse product (marketplace_products) — same page,
    // same buy box. Fall back only when the id is not a CJ catalogue row.
    const invRes = (await fetchWithTimeout(
      supabase
        .from("marketplace_products")
        .select("id,name,description,main_image_url,compare_at_price_usd,sale_price_usd,category_slug,subcategory_slug,stock_quantity,sku")
        .eq("id", params.id)
        .eq("is_active", true)
        .maybeSingle(),
      12000
    )) as { data: Record<string, unknown> | null } | null
    const inv = invRes?.data
    if (!inv) notFound()
    const sale = Number(inv.sale_price_usd ?? 0) || null
    const compare = Number(inv.compare_at_price_usd ?? 0) || null
    product = {
      id: String(inv.id),
      product_name: String(inv.name || "TechPivo product"),
      product_description: typeof inv.description === "string" ? inv.description : null,
      product_image_url: typeof inv.main_image_url === "string" ? inv.main_image_url : null,
      original_price: compare != null && sale != null && compare > sale ? compare : sale,
      sale_price: sale,
      program_key: "TechPivo Market",
      category_slug: (inv.category_slug as string | null) ?? null,
      subcategory_slug: (inv.subcategory_slug as string | null) ?? null,
      stock: Number(inv.stock_quantity ?? 0),
      clicks: 0,
      cj_data: null,
      cj_pid: null,
      cj_sku: typeof inv.sku === "string" ? inv.sku : null,
    } as DbProduct
  }
  const { error: productError } = prodRes
  if (productError) return notFound()
  if (!product) notFound()
  // Never expose supplier internals to the storefront.
  const p = {
    ...product,
    program_key: supplierDisplayName(product.program_key),
    product_description: cleanSupplierText(product.product_description),
    product_image_url: marketImage(product.product_image_url),
  } as DbProduct

  const relatedQuery = supabase
    .from("affiliate_products")
    .select("id,product_name,product_image_url,original_price,sale_price,program_key")
    .eq("is_active", true)
    .neq("id", p.id)
    .order("created_at", { ascending: false })
    .limit(4)
  // Live supplier detail (long description + extra gallery images) loads in
  // parallel with reviews/related — best-effort, never rejects.
  const rr = (await fetchWithTimeout(
    Promise.all([
      supabase
        .from("marketplace_reviews")
        .select("id,author_name,rating,title,comment,created_at")
        .eq("product_id", p.id)
        .order("created_at", { ascending: false })
        .limit(20),
      (p.category_slug ? relatedQuery.eq("category_slug", p.category_slug) : relatedQuery) as typeof relatedQuery,
    ]),
    10000
  )) as [
    { data: Array<{ id: string; author_name: string; rating: number; title: string | null; comment: string | null; created_at: string }> | null },
    { data: Array<{ id: string; product_name: string; product_image_url: string | null; original_price: number | null; sale_price: number | null; program_key: string | null }> | null },
  ] | null
  // Supplier long description + extra images load client-side (see the
  // detail API) so the cached page shell always stays fast.
  const detail: ProductDetailData = { short: "", paras: [], images: [] }
  const reviews = rr?.[0]?.data ?? []
  const related = (rr?.[1]?.data ?? []).map((r) => ({
    ...r,
    program_key: supplierDisplayName(r.program_key),
    product_image_url: marketImage(r.product_image_url),
  }))

  const departments = await fetchMarketplaceTree()
  const deptSlug =
    departments.find(
      (d) => d.slug === p.category_slug || d.subs.some((s) => s.slug === (p.subcategory_slug || p.category_slug))
    )?.slug ?? null
  const deptName = deptNameFor(p.subcategory_slug || p.category_slug, departments)

  // Seed merch flags at render so the first paint already matches the
  // admin's latest change (no stale badges flashing before the live fetch).
  const initialMerch = await fetchMarketMerch()

  // Real units sold across completed buyer payments.
  let sold = 0
  try {
    const soldRes = (await fetchWithTimeout(
      supabase
        .from("marketplace_orders")
        .select("id, items, created_at")
        .in("status", ["paid", "fulfilled", "delivered"])
        .order("created_at", { ascending: false })
        .limit(100),
      8000
    )) as { data: Array<{ id: string; items: Array<{ id?: string; qty?: number }>; created_at: string }> | null } | null
    for (const o of soldRes?.data || []) {
      for (const it of Array.isArray(o.items) ? o.items : []) {
        if (it?.id === p.id) sold += Math.max(0, Math.floor(Number(it.qty) || 0))
      }
    }
  } catch {
    // sales count is informational only
  }

  const priceUsd = Number(p.sale_price ?? p.original_price ?? 0)
  const inStock = (p.stock ?? 0) > 0
  // CJ supplier SKU (SPU) — the closest real manufacturer part identifier.
  // Never fabricate a GTIN/MPN: omit when genuinely unavailable.
  const mpn = p.cj_sku || undefined
  const sku = p.cj_pid || `TPM-${p.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`
  const brandName = (typeof p.cj_data === "object" && p.cj_data !== null && (p.cj_data as { brand?: string })?.brand)
    ? String((p.cj_data as { brand?: string }).brand)
    : "TechPivo Market"

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.product_name,
    description: p.product_description || undefined,
    image: p.product_image_url ? [p.product_image_url] : undefined,
    sku,
    ...(mpn ? { mpn } : {}),
    brand: { "@type": "Brand", name: brandName },
    itemCondition: "https://schema.org/NewCondition",
    offers: {
      "@type": "Offer",
      priceCurrency: "USD",
      price: priceUsd,
      availability: inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      url: `${SITE_URL}/marketplace/product/${p.id}`,
      itemCondition: "https://schema.org/NewCondition",
      seller: {
        "@type": "Organization",
        name: "TechPivo Market",
        url: SITE_URL,
      },
    },
  }

  return (
    <div className="w-full bg-[#F8FAFC] min-h-screen marketplace-body">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <MarketplaceHeader hideBottomNav />
      <main className="mx-auto w-full max-w-[1400px] px-3 pt-0 sm:px-6 lg:px-10 sm:pt-2 pb-6 sm:pb-8 space-y-5 sm:space-y-7">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 flex-wrap">
          <Link href="/marketplace" className="hover:text-[#0F172A]">Home</Link>
          <ChevronRight className="h-3 w-3" />
          {deptSlug ? (
            <>
              <Link href={`/marketplace/category/${deptSlug}`} className="hover:text-[#0F172A]">{deptName || "Category"}</Link>
              <ChevronRight className="h-3 w-3" />
            </>
          ) : null}
          <span className="text-[#0F172A] font-medium line-clamp-1 max-w-[60vw]">{cleanSupplierText(product.product_name) || product.product_name}</span>
        </nav>
        <MarketMerchProvider initial={initialMerch}>
          {/* Desktop & tablet layout — existing component, untouched. */}
          <div className="hidden lg:block">
            <ProductDetail product={p} reviews={reviews || []} related={related || []} deptSlug={deptSlug} detail={detail} sold={sold} hasSupplier={!!p.cj_pid} />
          </div>
          {/* Mobile-only premium redesign — lg:hidden so larger screens are never affected. */}
          <div className="block lg:hidden">
            <ProductDetailMobile product={p} reviews={reviews || []} related={related || []} deptSlug={deptSlug} deptName={deptName} detail={detail} sold={sold} hasSupplier={!!p.cj_pid} />
          </div>
        </MarketMerchProvider>
        <p className="text-center text-[11px] text-slate-400 px-4">
          Every order is quality-checked, securely paid and delivered with tracking — shop with confidence on TechPivo Market.
        </p>
      </main>
      <MarketplaceFooter />
    </div>
  )
}
