import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, ShoppingBag } from "lucide-react"
import { fetchMarketplaceTree } from "@/lib/marketplace-category-db"
import { fetchMixedWindow, fetchMarketBanners } from "@/lib/marketplace-products"
import { pageBannerOf } from "@/lib/marketplace-banners"
import { marketImage } from "@/lib/marketplace-images"
import { StorePageShell, CollectionHero } from "@/components/marketplace/store-shell"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Top Stores - TechPivo Market",
  description: "Browse TechPivo Market stores by department - curated tech in every aisle.",
}

export default async function MarketplaceTopStoresPage() {
  const [tree, banners] = await Promise.all([
    fetchMarketplaceTree(),
    fetchMarketBanners(),
  ])
  // A balanced slice from every department — each store card shows REAL
  // product thumbnails from its own catalog (never stock/generic imagery).
  const products = await fetchMixedWindow(tree.map((d) => d.slug), 8)

  // STRICT: a product belongs to a store only via its own category_slug.
  const thumbsOf = (deptSlug: string): string[] =>
    products
      .filter((p) => p.category_slug === deptSlug && p.product_image_url)
      .map((p) => p.product_image_url as string)
      .slice(0, 4)

  return (
    <StorePageShell trail={[{ label: "Top Stores" }]}>
      <CollectionHero
        kicker="Every aisle, curated"
        title="Top Stores"
        copy="Pick a store to browse its full range - every product quality-checked with tracked delivery."
        theme="orange"
        image={pageBannerOf(banners, "top_stores_image")}
        links={banners.links}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tree.map((d) => {
          const thumbs = thumbsOf(d.slug)
          return (
          <Link
            key={d.slug}
            href={`/marketplace/category/${d.slug}`}
            className="group overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg"
          >
            {/* Product thumbnail collage (up to 4 real photos, 2x2) */}
            <div className="relative h-44 overflow-hidden bg-[#F1F5F9]">
              {thumbs.length > 0 ? (
                <div className={`grid h-full w-full gap-0.5 ${thumbs.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
                  {thumbs.map((src, i) => (
                    <span key={i} className={`block overflow-hidden bg-white ${thumbs.length === 3 && i === 0 ? "row-span-2" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={marketImage(src)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                    </span>
                  ))}
                </div>
              ) : (
                <div className="flex h-full w-full items-center justify-center" style={{ background: "linear-gradient(120deg, #23272E 0%, #14171C 100%)" }}>
                  <ShoppingBag className="h-10 w-10 text-white/30" />
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/45 to-transparent" />
              <h2 className="absolute bottom-2.5 left-4 right-4 text-xl font-extrabold text-white drop-shadow">{d.name}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 p-4">
              {d.subs.slice(0, 4).map((s) => (
                <span key={s.slug} className="rounded-full bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                  {s.name}
                </span>
              ))}
              <span className="ml-auto inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#DC2626]">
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
