import type { Metadata } from "next"
import { MarketplaceHome } from "@/components/marketplace/marketplace-home"
import { MarketMerchProvider } from "@/components/marketplace/market-flags"
import { fetchMarketMerch } from "@/lib/marketplace-products"
import { MarketplaceHeader } from "@/components/marketplace/marketplace-header"
import { MobileHomeHeader } from "@/components/marketplace/mobile-home-header"
import { ErrorBoundary } from "@/components/marketplace/error-boundary"
import { MarketplaceErrorFallback } from "@/components/marketplace/marketplace-home"

export const revalidate = 60

export const metadata: Metadata = {
  title: "TechPivo Market — Curated Tech Products & Deals",
  description:
    "Shop curated tech products, gadgets and deals on TechPivo Market — editor-reviewed picks, flash sales, top vendors and buying guides.",
}

export default async function MarketplacePage() {
  // Seed the merch flags at render so the first paint already matches the
  // admin's latest change (no stale badges flashing before the live fetch).
  // Never throws — falls back to defaults if Supabase is unreachable so the
  // page can always render instead of surfacing the route error page.
  let initialMerch: { merch: import("@/lib/marketplace-merch").MarketMerch; saleBadges: boolean }
  try {
    initialMerch = await fetchMarketMerch()
  } catch {
    initialMerch = { merch: {}, saleBadges: true }
  }
  return (
    <MarketMerchProvider initial={initialMerch}>
      {/* Header bar — logo + wishlist + cart + menu (mobile + desktop) */}
      <ErrorBoundary fallback={<div className="h-20 w-full" />}>
        <MarketplaceHeader />
      </ErrorBoundary>
      {/* Mobile search bar — standalone, full width, under the header */}
      <ErrorBoundary fallback={<div className="h-20 w-full md:hidden" />}>
        <MobileHomeHeader className="md:hidden" />
      </ErrorBoundary>
      <ErrorBoundary fallback={<MarketplaceErrorFallback />}>
        <MarketplaceHome />
      </ErrorBoundary>
    </MarketMerchProvider>
  )
}
