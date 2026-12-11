"use client"

// Full-screen mobile live-search sheet: its OWN input state + suggestion
// query so typing re-renders just this sheet (not the whole header) and the
// keyboard stays snappy. Submit lands on /marketplace/search results.

import { useEffect, useState } from "react"
import { Search, X } from "lucide-react"
import { SuggestDropdown, useRemoteSuggest } from "./search-suggest"
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock"

export function MobileSearchSheet({
  onClose,
  onSubmit,
}: {
  onClose: () => void
  onSubmit: (q: string) => void
}) {
  const [q, setQ] = useState("")
  const { items, loading } = useRemoteSuggest(q)
  useBodyScrollLock(true)

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-white lg:hidden" role="dialog" aria-label="Search TechPivo Market">
      <div className="flex items-center gap-2 border-b border-[#E2E8F0] p-3">
        <button
          type="button"
          aria-label="Close search"
          onClick={onClose}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
        >
          <X className="h-5 w-5" />
        </button>
        <form
          className="relative flex flex-1 items-center rounded-full border border-[#CBD5E1] bg-white"
          onSubmit={(e) => {
            e.preventDefault()
            onClose()
            onSubmit(q)
          }}
        >
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search products, categories..."
            aria-label="Search TechPivo Market"
            enterKeyHint="search"
            className="h-10 w-full min-w-0 rounded-full bg-transparent px-4 text-sm text-[#0F172A] outline-none placeholder:text-slate-400"
          />
          <button type="submit" aria-label="Search" className="mr-1 flex h-9 shrink-0 items-center justify-center rounded-full bg-[#FF6B00] px-4 text-white">
            <Search className="h-4 w-4" />
          </button>
        </form>
      </div>
      <div className="relative flex-1 overflow-y-auto">
        <div className="relative mx-3 mt-2">
          <SuggestDropdown
            items={items}
            loading={loading}
            query={q}
            onPick={onClose}
            onSubmitAll={() => {
              onClose()
              onSubmit(q)
            }}
          />
        </div>
        <div className="px-4 py-4 text-xs text-slate-400">
          Tip: press Enter to see every match - products, categories and shops.
        </div>
      </div>
    </div>
  )
}
