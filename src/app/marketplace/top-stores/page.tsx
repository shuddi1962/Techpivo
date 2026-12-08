import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { fetchMarketplaceTree } from "@/lib/marketplace-category-db"
import { fetchStoreProducts, fetchMarketBanners } from "@/lib/marketplace-products"
import { pageBannerOf } from "@/lib/marketplace-banners"
import { marketImage } from "@/lib/marketplace-images"
import { StorePageShell, CollectionHero } from "@/components/marketplace/store-shell"
import { createPublicClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Top Stores — TechPivo Market",
  description: "Browse TechPivo Market stores by department — curated tech in every aisle.",
}

export default async function MarketplaceTopStoresPage() {
  const [products, banners, tree] = await Promise.all([
    fetchStoreProducts({ limit: 200 }),
    fetchMarketBanners(),
    fetchMarketplaceTree(),
  ])

  // Real product photos per store — never generic stock. One precise cover
  // query per department: the shared 1000-row catalog windows (PostgREST
  // caps every query) are biased toward the earliest imports and left whole
  // departments without a photo.
  const supabase = createPublicClient()
  const inDept = (deptSlug: string, subSlugs: string[], cat: string | null, sub: string | null) =>
    (cat !== null && (cat === deptSlug || subSlugs.includes(cat))) ||
    (sub !== null && (sub === deptSlug || subSlugs.includes(sub)))
  const coverOf = async (dept: { slug: string; subs: Array<{ slug: string }> }): Promise<string> => {
    try {
      const subSlugs = (dept.subs || []).map((s) => s.slug)
      const or =
        subSlugs.length > 0
          ? `category_slug.eq.${dept.slug},subcategory_slug.in.(${subSlugs.join(",")})`
          : `category_slug.eq.${dept.slug}`
      const { data } = await supabase
        .from("affiliate_products")
        .select("product_image_url")
        .eq("is_active", true)
        .not("product_image_url", "is", null)
        .neq("product_image_url", "")
        .or(or)
        .limit(1)
      const img = data?.[0]?.product_image_url
      if (img) return img
      const hit = products.find(
        (p) => inDept(dept.slug, subSlugs, p.category_slug, p.subcategory_slug) && p.product_image_url
      )
      return hit?.product_image_url || ""
    } catch {
      return ""
    }
  }
  const covers = new Map<string, string>()
  await Promise.all(
    tree.map(async (d) => {
      const cover = await coverOf(d)
      if (cover) covers.set(d.slug, cover)
    })
  )

  return (
    <StorePageShell trail={[{ label: "Top Stores" }]}>
      <CollectionHero
        kicker="Every aisle, curated"
        title="Top Stores"
        copy="Pick a store to browse its full range — every product quality-checked with tracked delivery."
        theme="orange"
        image={pageBannerOf(banners, "top_stores_image")}
        links={banners.links}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tree.map((d) => {
          const cover = covers.get(d.slug) || ""
          return (
          <Link
            key={d.slug}
            href={`/marketplace/category/${d.slug}`}
            className="group overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg"
          >
            <div className="relative h-44 overflow-hidden bg-[#23272E]">
              {cover ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={marketImage(cover)}
                    alt={d.name}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                </>
              ) : (
                <div className="flex h-full w-full items-center justify-center" style={{ background: "linear-gradient(120deg, #23272E 0%, #14171C 100%)" }}>
                  <span className="text-4xl font-bold text-white/20">{d.name.charAt(0)}</span>
                </div>
              )}
              <h2 className="absolute bottom-3 left-4 right-4 text-xl font-bold text-white">{d.name}</h2>
            </div>
            <div className="flex flex-wrap gap-1.5 p-4">
              {d.subs.slice(0, 4).map((s) => (
                <span key={s.slug} className="rounded-full bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-medium text-slate-600">
                  {s.name}
                </span>
              ))}
              <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#DC2626]">
                Shop now <ArrowRight className="h-3 w-3" />
              </span>
            </div>
          </Link>
          )
        })}
      </div>
    </StorePageShell>
  )
}
