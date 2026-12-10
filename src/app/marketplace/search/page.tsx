import type { Metadata } from "next"
import { Suspense } from "react"
import { SearchResults } from "./search-results"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Search TechPivo Market",
  description: "Search every product, department and category on TechPivo Market.",
  robots: { index: false, follow: true },
}

export default function MarketplaceSearchPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10">
          <div className="h-10 w-2/3 animate-pulse rounded-xl bg-slate-100" />
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="h-56 animate-pulse rounded-2xl bg-slate-100" />
            ))}
          </div>
        </div>
      }
    >
      <SearchResults />
    </Suspense>
  )
}
