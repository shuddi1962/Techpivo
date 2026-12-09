import type { Metadata } from "next"
import { fetchStoreProducts, fetchMarketBanners, fetchMarketMerch } from "@/lib/marketplace-products"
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
    fetchStoreProducts({ limit: 150 }),
    fetchMarketBanners(),
    fetchMarketMerch(),
  ])
  const { merch, saleBadges } = merchState
  // Only admin-approved discounts appear as deals.
  const deals = all.filter((p) => discountOf(p) > 0 && showSaleBadge(saleBadges, merch, p.id))
  // "Best products" score: depth of discount weighted with real popularity
  // (clicks, rating, reviews) — never fabricated numbers.
  const score = (p: (typeof deals)[number]) =>
    discountOf(p) * 2 +
    Math.min(15, (Number(p.clicks) || 0) / 60) +
    (Number(p.rating) || 0) +
    Math.min(5, (Number(p.reviews) || 0) / 10)
  // Auto-rotation: the lineup is re-dealt every calendar day (UTC) so the
  // page updates itself daily — deterministic within the day, so every
  // visitor sees the same "Deals of the Day" and the page stays cacheable.
  const dayBucket = Math.floor(Date.now() / 86_400_000)
  const ranked = [...deals].sort((a, b) => score(b) - score(a))
  const k = ranked.length > 0 ? dayBucket % ranked.length : 0
  const products = [...ranked.slice(k), ...ranked.slice(0, k)]
  return (
    <StorePageShell trail={[{ label: "Deals of the Day" }]}>
      <CollectionHero
        kicker="Limited-time price drops"
        title="Deals of the Day"
        copy="The biggest discounts in the store right now — when the price drops, it goes fast."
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
