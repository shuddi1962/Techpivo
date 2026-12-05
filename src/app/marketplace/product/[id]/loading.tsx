import Link from "next/link"
import { MarketplaceHeader, MarketplaceFooter } from "@/components/marketplace/marketplace-header"

// Instant-loading skeleton shown while the product page fetches, so a
// product-card click feels immediate instead of blank.
export default function ProductLoading() {
  return (
    <div className="w-full bg-[#F8FAFC] min-h-screen marketplace-body">
      <MarketplaceHeader />
      <main className="mx-auto w-full max-w-[1400px] px-3 sm:px-6 lg:px-10 sm:pt-2 pb-5 space-y-6">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 flex-wrap mb-2">
          <Link href="/marketplace" className="hover:text-[#0F172A]">Home</Link>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-[#E2E8F0]" />
            <span className="h-4 w-20 rounded-full bg-[#E2E8F0]" />
          </span>
        </nav>
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* image skeleton */}
          <div className="lg:col-span-2 space-y-3">
            <div className="aspect-square rounded-2xl border border-[#E2E8F0] bg-[#E2E8F0] animate-pulse" />
            <div className="grid grid-cols-2 gap-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="aspect-square rounded-xl border border-[#E2E8F0] bg-[#E2E8F0] animate-pulse" />
              ))}
            </div>
          </div>
          {/* info skeleton */}
          <div className="lg:col-span-2 space-y-4">
            <div className="h-4 w-3/4 rounded-full bg-[#E2E8F0] animate-pulse" />
            <div className="h-10 w-full rounded-lg bg-[#E2E8F0] animate-pulse" />
            <div className="h-8 w-1/2 rounded-full bg-[#E2E8F0] animate-pulse" />
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-4 w-3/4 rounded-full bg-[#E2E8F0] animate-pulse" />
              ))}
            </div>
            <div className="h-10 w-full rounded-lg bg-[#E2E8F0] animate-pulse" />
            <div className="h-12 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] animate-pulse" />
          </div>
        </div>
        <div className="h-40 w-full rounded-2xl border border-[#E2E8F0] bg-[#E2E8F0] animate-pulse" />
      </main>
      <MarketplaceFooter />
    </div>
  )
}
