"use client"

import { useState } from "react"
import { Search } from "lucide-react"
import { useMarketCart } from "@/lib/marketplace-cart"
import { cn } from "@/lib/utils"

const WISH_KEY = "tp_market_wish_v1"

function readWishCount(): number {
  if (typeof window === "undefined") return 0
  try {
    const raw = window.localStorage.getItem(WISH_KEY)
    const arr = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(arr) ? arr.length : 0
  } catch {
    return 0
  }
}

/**
 * Mobile search bar - the first row of the hero banner section (same
 * horizontal insets as the hero carousel below it, tight gap between the
 * two so they read as one section under the header). Renders a search
 * input with an orange Search button flush at the right edge of the box.
 */
export function MobileHomeHeader({
  className,
  onSearch,
}: {
  className?: string
  onSearch?: (q: string) => void
}) {
  const [query, setQuery] = useState("")
  const [suggestOpen, setSuggestOpen] = useState(false)

  const cartLines = useMarketCart()
  const liveCartCount = cartLines.reduce((s, l) => s + l.qty, 0)
  const liveWishCount = readWishCount()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setSuggestOpen(false)
    const q = query.trim()
    if (!q) return
    if (onSearch) {
      onSearch(q)
      return
    }
    // Full navigation so every store page (and the homepage's mount-time
    // ?q= handler) picks the query up - a bare router.push would not
    // re-run the homepage's search effect.
    window.location.assign(`/marketplace?q=${encodeURIComponent(q)}`)
  }

  return (
    <div className={cn("w-full px-3 sm:px-6 lg:px-10 pt-2 pb-0", className)} style={{ marginTop: 0, marginBottom: 0, paddingTop: 8, paddingBottom: 0 }}>
      <div className="relative w-full rounded-xl overflow-hidden overflow-x-hidden border border-[#CBD5E1] bg-white">
        <form className="relative flex w-full h-11 m-0" onSubmit={submit} role="search">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 min-w-0 bg-transparent px-4 text-sm text-black placeholder:text-slate-600 focus:outline-none h-full m-0 pr-14"
            placeholder="Search TechPivo Market..."
          />
          <button type="submit" aria-label="Search" className="absolute right-0 top-0 bottom-0 w-12 rounded-none border-0 bg-[#FF6B00] hover:bg-[#e86000] text-white flex items-center justify-center px-3">
            <Search className="h-6 w-6 shrink-0" />
          </button>
        </form>
      </div>
    </div>
  )
}
