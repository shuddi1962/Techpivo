import type { Metadata } from "next"
import { fetchMixedWindow, fetchMarketBanners, fetchMarketMerch } from "@/lib/marketplace-products"
import { fetchMarketplaceTree } from "@/lib/marketplace-category-db"
import { pageBannerOf } from "@/lib/marketplace-banners"
import { ProductListing } from "@/components/marketplace/product-listing"
import { StorePageShell, CollectionHero } from "@/components/marketplace/store-shell"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Shop All Products — TechPivo Market",
  description: "Browse every product on TechPivo Market — filter by price, color, size, rating and more.",
}

export default async function MarketplaceShopPage() {
  // Balanced feed: a slice from EVERY department, re-dealt every 10 minutes —
  // the shop page never collapses into a single category's items.
  const [tree, banners, merchState] = await Promise.all([
    fetchMarketplaceTree(),
    fetchMarketBanners(),
    fetchMarketMerch(),
  ])
  const products = await fetchMixedWindow(tree.map((d) => d.slug), 12)
  return (
    <StorePageShell trail={[{ label: "Shop" }]}>
      <CollectionHero
        kicker="TechPivo Market"
        title="Shop All Products"
        copy="Every product in one place — use the filters to narrow by price, color, size, rating and features."
        image={pageBannerOf(banners, "shop_image")}
        links={banners.links}
      />
      <ProductListing products={products} initialMerch={merchState} />
    </StorePageShell>
  )
}
