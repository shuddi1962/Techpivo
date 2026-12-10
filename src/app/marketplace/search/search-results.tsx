"use client"

// Search results for the Market: real destinations - product cards link to
// product pages, matching categories link to category/shop pages. This is
// where every store search box lands (desktop header, mobile overlay, home
// hero) instead of the homepage.

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ChevronRight, LayoutGrid, PackageSearch, Search, Store } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { marketImage } from "@/lib/marketplace-images"
import { useMarketCurrency, useFxRate, formatMarketPrice } from "@/lib/marketplace-pricing"
import { useMarketplaceTree } from "@/components/marketplace/market-category-store"
import type { MarketDepartment } from "@/lib/marketplace-categories"

interface ResultProduct {
  id: string
  product_name: string
  product_image_url: string | null
  sale_price: number | null
  original_price: number | null
  category_slug: string | null
  subcategory_slug: string | null
}

interface CatHit {
  name: string
  href: string
  kind: "department" | "subcategory" | "leaf"
}

function slugifyCat(s: string): string {
  return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
}

export function SearchResults() {
  const params = useSearchParams()
  const router = useRouter()
  const q = (params.get("q") || "").trim()
  const dept = (params.get("dept") || "").trim()
  const [input, setInput] = useState(q)
  const [items, setItems] = useState<ResultProduct[]>([])
  const [loading, setLoading] = useState(false)
  const tree = useMarketplaceTree()
  const currency = useMarketCurrency()
  const rate = useFxRate(currency)

  useEffect(() => setInput(q), [q])

  const runSearch = useCallback(
    (next: string) => {
      const t = next.trim()
      const p = new URLSearchParams()
      if (t) p.set("q", t)
      if (dept) p.set("dept", dept)
      router.push(p.size > 0 ? `/marketplace/search?${p.toString()}` : "/marketplace/search")
    },
    [dept, router]
  )

  useEffect(() => {
    const t = q.trim()
    if (t.length < 2) {
      setItems([])
      return
    }
    let alive = true
    setLoading(true)
    const safe = t.replace(/[%_\\(),]/g, "")
    void (async () => {
      try {
        let query = createClient()
          .from("affiliate_products")
          .select("id,product_name,product_image_url,sale_price,original_price,category_slug,subcategory_slug")
          .eq("is_active", true)
          .or(`product_name.ilike.%${safe}%,product_description.ilike.%${safe}%`)
          .order("clicks", { ascending: false, nullsFirst: false })
          .limit(48)
        if (dept) query = query.eq("category_slug", dept)
        const { data } = await query
        if (alive) setItems((data || []) as ResultProduct[])
      } catch {
        if (alive) setItems([])
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [q, dept])

  // Category / shop destinations matching the query (or the full tree when empty).
  const catHits = useMemo<CatHit[]>(() => {
    const needle = q.trim().toLowerCase()
    const out: CatHit[] = []
    for (const d of tree as MarketDepartment[]) {
      const deptMatch = !needle || d.name.toLowerCase().includes(needle) || d.slug.includes(needle)
      if (deptMatch) out.push({ name: d.name, href: `/marketplace/category/${d.slug}`, kind: "department" })
      for (const s of d.subs || []) {
        const subMatch = !needle || s.name.toLowerCase().includes(needle) || s.slug.includes(needle)
        if (subMatch) out.push({ name: `${s.name} · ${d.name}`, href: `/marketplace/category/${d.slug}/${s.slug}`, kind: "subcategory" })
        if (out.length > 18) break
      }
      if (out.length > 18) break
    }
    return out.slice(0, 18)
  }, [tree, q])

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
      {/* Search box - live submit to this page */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          runSearch(input)
        }}
        role="search"
        className="flex w-full items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-sm"
      >
        <Search className="ml-2 h-5 w-5 shrink-0 text-slate-400" />
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search products, categories, departments..."
          aria-label="Search TechPivo Market"
          className="h-10 w-full min-w-0 rounded-xl border-0 bg-transparent text-[15px] text-[#0F172A] outline-none placeholder:text-slate-400"
        />
        <button type="submit" className="shrink-0 rounded-xl bg-[#FF6B00] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#e86000]">
          Search
        </button>
      </form>

      {q && (
        <p className="mt-4 text-sm text-slate-600">
          {loading ? "Searching..." : `${items.length} product${items.length === 1 ? "" : "s"} for `}
          {!loading && <strong className="text-[#0F172A]">“{q}”</strong>}
          {dept && !loading && <span className="text-slate-400"> in {dept.replace(/-/g, " ")}</span>}
        </p>
      )}

      {/* Category & shop destinations */}
      {catHits.length > 0 && (
        <section className="mt-5" aria-label="Matching categories and shops">
          <div className="mb-2.5 flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-[#FF6B00]" />
            <h2 className="text-[13px] font-extrabold uppercase tracking-wider text-slate-500">Categories & shops</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {catHits.map((c) => (
              <Link
                key={c.href + c.name}
                href={c.href}
                prefetch
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#0F172A] transition-colors hover:border-[#FF6B00] hover:text-[#FF6B00]"
              >
                {c.kind === "department" ? <Store className="h-3.5 w-3.5 text-[#FF6B00]" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-300" />}
                {c.name}
              </Link>
            ))}
            <Link
              href="/marketplace/shop"
              prefetch
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0F172A] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E293B]"
            >
              <Store className="h-3.5 w-3.5" /> Browse the whole shop
            </Link>
          </div>
        </section>
      )}

      {/* Product results */}
      <section className="mt-6" aria-label="Product results">
        {items.length === 0 && !loading ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white px-4 py-12 text-center">
            <PackageSearch className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            <p className="font-bold text-[#0F172A]">{q ? `No products match “${q}”` : "Search the whole catalogue"}</p>
            <p className="mt-1 text-sm text-slate-500">
              Try a shorter keyword, or{" "}
              <Link href="/marketplace/shop" className="font-semibold text-[#FF6B00] hover:underline">
                browse the shop
              </Link>
              .
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {items.map((p) => {
              const price = Number(p.sale_price ?? p.original_price ?? 0)
              const old = p.original_price && Number(p.original_price) > Number(p.sale_price ?? 0) ? Number(p.original_price) : null
              return (
                <Link
                  key={p.id}
                  href={`/marketplace/product/${p.id}`}
                  prefetch
                  className="group rounded-2xl border border-[#E2E8F0] bg-white p-2.5 transition-all hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-12px_rgba(15,23,42,0.18)]"
                >
                  <div className="relative aspect-square overflow-hidden rounded-xl bg-slate-50">
                    <span className="absolute inset-0 flex items-center justify-center text-2xl font-bold text-slate-200">
                      {(p.product_name || "?").charAt(0).toUpperCase()}
                    </span>
                    {p.product_image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={marketImage(p.product_image_url)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        onError={(e) => {
                          e.currentTarget.style.display = "none"
                        }}
                      />
                    )}
                  </div>
                  <p className="mt-2 line-clamp-2 min-h-[2.4em] text-[12px] font-medium leading-snug text-[#0F172A]">{p.product_name}</p>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-[14px] font-extrabold text-[#0F172A]">{formatMarketPrice(price, rate, currency)}</span>
                    {old && (
                      <span className="text-[11px] text-slate-400 line-through">{formatMarketPrice(old, rate, currency)}</span>
                    )}
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
