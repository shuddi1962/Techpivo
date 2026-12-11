import type { Metadata } from "next"
import { fetchSectionWindow, fetchMarketBanners, fetchMarketMerch } from "@/lib/marketplace-products"
import { pageBannerOf } from "@/lib/marketplace-banners"
import { discountOf } from "@/lib/marketplace-catalog"
import { showSaleBadge } from "@/lib/marketplace-merch"
import { ProductListing } from "@/components/marketplace/product-listing"
import { StorePageShell, CollectionHero } from "@/components/marketplace/store-shell"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Deals of the Day — TechPivo Market",
  description: "Today's biggest price drops on TechPivo Market — quality-checked products with tracked delivery.",
}

export default async function MarketplaceDealsPage() {
  const [all, banners, merchState] = await Promise.all([
    fetchSectionWindow({ section: "deals", limit: 60 }),
    fetchMarketBanners(),
    fetchMarketMerch(),
  ])
  const { merch, saleBadges } = merchState
  // Only real discounts with admin-approved badges appear as deals (the
  // section fetch already draws from the live promo rotation - this is the
  // final display gate, and it never strips the whole rail on its own).
  const deals = all.filter((p) => discountOf(p) > 0 && showSaleBadge(saleBadges, merch, p.id))
  const products = deals.length > 0 ? deals : all.filter((p) => discountOf(p) > 0)
  return (
    <StorePageShell trail={[{ label: "Deals of the Day" }]}>
      <CollectionHero
        kicker="Limited-time price drops"
        title="Deals of the Day"
        copy="The biggest discounts in the store right now - when the price drops, it goes fast."
        theme="red"
        image={pageBannerOf(banners, "deals_image")}
        links={banners.links}
      />
      <ProductListing
        products={products}
        initialMerch={merchState}
        defaultSort="discount"
        emptyHint="No price drops right now"
      />
    </StorePageShell>
  )
}
