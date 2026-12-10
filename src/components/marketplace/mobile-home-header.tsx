"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Search } from "lucide-react"
import { useMarketCart } from "@/lib/marketplace-cart"
import { cn } from "@/lib/utils"
import { SuggestDropdown, useRemoteSuggest } from "./search-suggest"
import { useMarketplaceTree } from "./market-category-store"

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
 * Mobile search bar — live suggestions like desktop. Product names/pop-ups
 * appear as you type and link straight to each product page; pressing Enter
 * runs a full search. Renders within the hero banner section.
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
  const { items: suggestItems, loading: suggestLoading } = useRemoteSuggest(query)
  const searchBoxRef = useRef<HTMLDivElement>(null)

  const cartLines = useMarketCart()
  const liveCartCount = cartLines.reduce((s, l) => s + l.qty, 0)
  const liveWishCount = readWishCount()

  // Match marketplace departments / subcategories to the typed query so
  // shoppers can jump straight to a category page from suggestions.
  const departments = useMarketplaceTree()
  const q = query.trim().toLowerCase()
  const matchCategories = useMemo(() => {
    if (q.length < 2) return []
    const out: Array<{ slug: string; name: string }> = []
    const seen = new Set<string>()
    for (const dep of departments) {
      if (dep.name.toLowerCase().includes(q) && !seen.has(dep.slug)) {
        seen.add(dep.slug)
        out.push({ slug: dep.slug, name: dep.name })
      }
      for (const sub of dep.subs || []) {
        if (sub.name.toLowerCase().includes(q) && !seen.has(sub.slug)) {
          seen.add(sub.slug)
          out.push({ slug: sub.slug, name: `${dep.name} › ${sub.name}` })
        }
      }
    }
    return out.slice(0, 6)
  }, [departments, q])

  // Open the suggestion panel once enough chars are typed; close on submit.
  useEffect(() => {
    if (query.trim().length >= 2 && query.trim() !== "") setSuggestOpen(true)
    else setSuggestOpen(false)
  }, [query])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (searchBoxRef.current && !searchBoxRef.current.contains(t)) setSuggestOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSuggestOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [])

const doSearch = (q: string) => {
  setSuggestOpen(false)
  // Land on real search results (products -> product pages, categories ->
  // category/shop pages) - never the homepage filter again.
  window.location.assign(`/marketplace/search?q=${encodeURIComponent(q)}`)
}

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    if (q) doSearch(q)
  }

  const onPick = () => setSuggestOpen(false)

  return (
    <div className={cn("w-full px-3 sm:px-6 lg:px-10 pt-2 pb-0", className)} style={{ marginTop: 0, marginBottom: 0, paddingTop: 8, paddingBottom: 0 }}>
      <div ref={searchBoxRef} className="relative w-full rounded-xl overflow-hidden overflow-x-hidden border border-[#CBD5E1] bg-white">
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
        <SuggestDropdown
          items={suggestItems}
          categories={matchCategories}
          loading={suggestLoading}
          query={query}
          onPick={onPick}
          onSubmitAll={() => doSearch(query)}
        />
      </div>
    </div>
  )
}
