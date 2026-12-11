"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { rotationBucket, takeTimeRotated } from "@/lib/marketplace-rotation"
import {
  ArrowLeftRight, ChevronLeft, ChevronRight, Eye, Heart,
  Package, ShoppingCart, Cpu, Smartphone, Laptop,
  Wrench, Shirt, Baby, Hammer, Book, ShoppingBag, Clock, Sparkles, Monitor,
  Globe, CreditCard, Car, Home, Trophy,
} from "lucide-react"
import type { MarketDepartment } from "@/lib/marketplace-categories"
import type { DemoProduct } from "@/lib/marketplace"
import { marketImage } from "@/lib/marketplace-images"
import { createClient } from "@/lib/supabase/client"
import { fetchWithTimeout } from "@/lib/fetch-timeout"
import { openQuickView } from "@/lib/marketplace-events"
import { readCompare, toggleCompareStored } from "@/lib/marketplace-compare"
import { MarketPrice } from "./market-price"
import { useSaleEnd } from "./sale-countdown"
import { useProductDiscount } from "./market-flags"
import { cleanProductTitle } from "@/lib/marketplace-copy"
import { ErrorBoundary } from "./error-boundary"

/** DB row -> DemoProduct for the sub-filter top-up fetch. */
function subRowToDemo(r: Record<string, unknown>): DemoProduct {
  const sale = Number(r.sale_price ?? 0) || Number(r.original_price ?? 0) || 0
  const compare = Number(r.original_price ?? 0)
  return {
    id: String(r.id),
    name: cleanProductTitle(String(r.product_name || "")) || "Product",
    category: "",
    price: sale,
    oldPrice: compare > sale * 1.02 ? compare : undefined,
    rating: 0,
    reviews: 0,
    image: marketImage(String(r.product_image_url || "")),
    category_slug: (r.category_slug as string | null) ?? null,
    subcategory_slug: (r.subcategory_slug as string | null) ?? null,
  }
}

const DEPT_ICON_MAP: Record<string, any> = {
  Cpu, Smartphone, Laptop, Wrench, Shirt, Baby, Hammer, Book, ShoppingBag,
  Clock, Sparkles, Monitor, Package, Globe, CreditCard, Car, Home, Trophy,
}

function resolveDeptIcon(iconName: string | null | undefined) {
  if (!iconName) return undefined
  const key = iconName.trim()
  if (DEPT_ICON_MAP[key]) return DEPT_ICON_MAP[key]
  return undefined
}

interface CatCardProps {
  p: DemoProduct
  onAdd: (p: DemoProduct) => void
  wished: Record<string, boolean>
  onWish: (id: string) => void
  added: Record<string, boolean>
  href?: string
}

// Compact product card matching the screenshot category-section layout:
// square image box, name, genuine rating, price, original price/discount,
// Add to Cart + Wishlist + Compare action row.
export function CategoryProductCard({
  p,
  onAdd,
  wished,
  onWish,
  added,
  href,
}: CatCardProps) {
  const saleEnd = useSaleEnd(p.id)
  const { pct: discount, oldPrice } = useProductDiscount(p, p.id)
  const showSale = discount > 0
  const [compared, setCompared] = useState(() => !!readCompare()[p.id])
  const toggleCompare = () => setCompared(toggleCompareStored(p.id))

  const iconBtn =
    "flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-slate-500 shadow-[0_4px_16px_rgba(15,23,42,0.15)] backdrop-blur-sm transition-all hover:scale-105 hover:text-[#0F172A] active:scale-95"

  const rating = p.reviews && p.reviews > 0 ? p.rating : null
  const ratingDisplay = rating != null && rating > 0 ? Math.round(rating * 10) / 10 : null

  return (
    <div className="group relative flex w-48 shrink-0 flex-col bg-white rounded-xl border border-[#E5E7EB] shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-[0_12px_32px_-12px_rgba(15,23,42,0.2)]">
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-[#F8FAFC]">
        {p.image ? (
          <img
            src={marketImage(p.image)}
            alt={p.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none" }}
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center" aria-hidden>
            <Package className="h-8 w-8 text-slate-200" />
          </span>
        )}
        {showSale && (
          <span className="absolute left-1.5 top-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-[#F59E0B] text-[9px] font-bold text-[#0F172A] shadow-sm">
            -{discount}%
          </span>
        )}
        <div className="absolute right-1.5 top-1.5 z-10 flex flex-col gap-1.5 opacity-0 translate-y-1 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
          <button
            type="button"
            onClick={() => onWish(p.id)}
            aria-label={wished[p.id] ? "Remove from wishlist" : "Add to wishlist"}
            aria-pressed={!!wished[p.id]}
            title="Wishlist"
            className={`${iconBtn} ${wished[p.id] ? "!bg-[#EF4444] !text-white" : "hover:!text-[#EF4444]"}`}
          >
            <Heart className={`h-4 w-4 ${wished[p.id] ? "fill-current" : ""}`} />
          </button>
          {href && (
            <button
              type="button"
              onClick={() => openQuickView(p.id)}
              aria-label={`Quick view ${p.name}`}
              title="Quick view"
              className={iconBtn}
            >
              <Eye className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleCompare}
            aria-label={compared ? "Remove from compare" : "Add to compare"}
            aria-pressed={compared}
            title="Compare"
            className={`${iconBtn} ${compared ? "!bg-[#0F172A] !text-white" : ""}`}
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
        </div>
        {href && (
          <div className="absolute inset-x-1 bottom-1 z-10 hidden translate-y-[130%] transition-transform duration-300 ease-out group-hover:translate-y-0 md:block">
            <button
              type="button"
              onClick={() => onAdd(p)}
              className={`flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold shadow-[0_8px_24px_rgba(15,23,42,0.3)] backdrop-blur-sm transition-colors active:scale-[0.99] ${added[p.id] ? "bg-[#0B0F19]/95 text-white" : "bg-[#0F172A]/95 text-white hover:bg-[#F59E0B] hover:text-[#0F172A]"}`}
            >
              {added[p.id] ? (
                <>
                  <ShoppingCart className="h-3.5 w-3.5" fill="current" /> Added
                </>
              ) : (
                <>
                  <ShoppingCart className="h-3.5 w-3.5" /> Add to Cart
                </>
              )}
            </button>
          </div>
        )}
        <div className="relative z-10 px-2 pb-2 md:hidden">
          <button
            type="button"
            onClick={() => onAdd(p)}
            className={`flex w-full items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-semibold transition-colors active:scale-[0.99] ${added[p.id] ? "bg-[#0B0F19] text-white" : "bg-[#F6F7F9] text-[#0F172A] active:bg-[#F59E0B]"}`}
          >
            {added[p.id] ? (
              <>
                <ShoppingCart className="h-3.5 w-3.5" fill="current" /> Added
              </>
            ) : (
              <>
                <ShoppingCart className="h-3.5 w-3.5" /> Add
              </>
            )}
          </button>
        </div>
      </div>
      <div className="mt-1 flex flex-col gap-1 px-2">
        <p title={p.name} className="line-clamp-2 text-[12px] font-medium leading-tight text-[#0F172A] transition-colors group-hover:text-[#B45309]">
          {cleanProductTitle(p.name)}
        </p>
        {ratingDisplay != null ? (
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <span
                key={star}
                className={`text-[10px] ${star <= ratingDisplay ? "text-[#F59E0B]" : "text-[#E2E8F0]"}`}
              >
                ★
              </span>
            ))}
            <span className="text-[10px] text-slate-400">({p.reviews})</span>
          </div>
        ) : null}
        <div className="flex items-baseline gap-1">
          <MarketPrice usd={p.price} className="text-[13px] font-semibold tabular-nums text-[#0F172A]" />
          {showSale && oldPrice && (
            <MarketPrice usd={oldPrice} className="text-[10px] tabular-nums text-slate-400 line-through" />
          )}
        </div>
      </div>
      {href ? (
        <Link href={href} aria-label={p.name} className="absolute inset-0 z-0 rounded-xl focus:outline-none" />
      ) : null}
    </div>
  )
}

interface CategoryShoppingSectionProps {
  dept: MarketDepartment
  products: DemoProduct[]
  deptOf: Map<string, string>
  onAdd: (p: DemoProduct) => void
  wished: Record<string, boolean>
  onWish: (id: string) => void
  added: Record<string, boolean>
  sideBanner?: string
  sideLink?: string
}

// One category shopping section per major department following the screenshot:
// TOP ROW: category title left · subcategory links right · carousel arrows far right
// DIVIDER: thin neutral border with brand-color accent segment
// MAIN ROW: promotional category banner LEFT (~20-21%) · horizontal product row RIGHT (~79-80%)
export function CategoryShoppingSection({
  dept,
  products,
  deptOf,
  onAdd,
  wished,
  onWish,
  added,
  sideBanner,
  sideLink,
}: CategoryShoppingSectionProps) {
  const railRef = useRef<HTMLDivElement>(null)
  const subRailRef = useRef<HTMLDivElement>(null)

  // Products strictly belonging to this department (by stored category).
  const deptProducts = useMemo(
    () => products.filter((p) => deptOf.get(p.id) === dept.slug),
    [products, deptOf, dept.slug]
  )

  // Selected subcategory filter - null means show all department products.
  const [selectedSub, setSelectedSub] = useState<string | null>(null)
  // Live top-up for a sub filter whose slice of the page pool is thin: the
  // home pool only holds ~240 rows across 14 departments, so filtering by a
  // sub in-place often showed zero products ("no product in this page").
  const [subExtra, setSubExtra] = useState<Record<string, DemoProduct[]>>({})

  // Filtered product set based on selected subcategory, rotated every 10 minutes
  // so different products within the department get their turn over time.
  const bucket = rotationBucket()
  const filteredSub = useMemo(
    () => (selectedSub ? deptProducts.filter((p) => p.subcategory_slug === selectedSub) : deptProducts),
    [deptProducts, selectedSub]
  )
  useEffect(() => {
    if (!selectedSub) return
    if (filteredSub.length >= 6) {
      setSubExtra((st) => (st[selectedSub] ? { ...st, [selectedSub]: [] } : st))
      return
    }
    if ((subExtra[selectedSub] || []).length > 0) return
    let alive = true
    const supabase = createClient()
    void fetchWithTimeout(
      supabase
        .from("affiliate_products")
        .select("id,product_name,product_image_url,original_price,sale_price,category_slug,subcategory_slug")
        .eq("is_active", true)
        .eq("category_slug", dept.slug)
        .eq("subcategory_slug", selectedSub)
        .or("stock.is.null,stock.gt.0")
        .order("clicks", { ascending: false, nullsFirst: false })
        .limit(12),
      8000
    )
      .then((r) => {
        const data = (r as { data?: Record<string, unknown>[] } | null)?.data
        if (!alive || !data || data.length === 0) return
        setSubExtra((st) => ({ ...st, [selectedSub]: data.map(subRowToDemo) }))
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSub, filteredSub.length, dept.slug])

  const shownProducts = useMemo(() => {
    let pool: DemoProduct[] = filteredSub
    if (selectedSub) {
      const extra = (subExtra[selectedSub] || []).filter((x) => !pool.some((f) => f.id === x.id))
      pool = [...pool, ...extra]
    }
    return takeTimeRotated(pool, bucket, pool.length)
  }, [filteredSub, selectedSub, subExtra, bucket])

  const Icon = resolveDeptIcon(dept.icon)
  const promoImage = sideBanner || dept.banner_image || dept.image

  // Product rail scroll state.
  const [canScrollPrev, setCanScrollPrev] = useState(false)
  const [canScrollNext, setCanScrollNext] = useState(false)

  const updateScrollState = useCallback(() => {
    const el = railRef.current
    if (!el) return
    setCanScrollPrev(el.scrollLeft > 10)
    setCanScrollNext(el.scrollLeft < el.scrollWidth - el.clientWidth - 10)
  }, [])

  useEffect(() => {
    updateScrollState()
    const el = railRef.current
    el?.addEventListener("scroll", updateScrollState, { passive: true })
    return () => el?.removeEventListener("scroll", updateScrollState)
  }, [updateScrollState])

  const scrollBy = (delta: number) => {
    const el = railRef.current
    if (!el) return
    el.scrollBy({ left: delta, behavior: "smooth" })
    setTimeout(updateScrollState, 300)
  }

  // Subcategory rail scroll state.
  const [subCanScrollPrev, setSubCanScrollPrev] = useState(false)
  const [subCanScrollNext, setSubCanScrollNext] = useState(false)

  const updateSubScrollState = useCallback(() => {
    const el = subRailRef.current
    if (!el) return
    setSubCanScrollPrev(el.scrollLeft > 10)
    setSubCanScrollNext(el.scrollLeft < el.scrollWidth - el.clientWidth - 10)
  }, [])

  useEffect(() => {
    updateSubScrollState()
    const el = subRailRef.current
    el?.addEventListener("scroll", updateSubScrollState, { passive: true })
    return () => el?.removeEventListener("scroll", updateSubScrollState)
  }, [updateSubScrollState])

  const scrollSubBy = (delta: number) => {
    const el = subRailRef.current
    if (!el) return
    el.scrollBy({ left: delta, behavior: "smooth" })
    setTimeout(updateSubScrollState, 300)
  }

  // All subcategories (no artificial slice — every one is accessible).
  const subLinks = useMemo(
    () => (dept.subs || []),
    [dept.subs]
  )

  const isSubActive = (slug: string) => selectedSub === slug

  return (
    <section aria-label={`Shop ${dept.name}`} className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
      {/* TOP ROW — title, then a full-width swipeable subcategory rail on
          phones (chips must stay visible) and title | chips | arrows on
          desktop. Arrows are desktop-only: touch swipes the rail instead. */}
      <div className="px-4 sm:px-5 py-4 border-b border-[#E2E8F0]">
        <div className="flex items-center gap-2">
          {Icon && (
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F59E0B]/10">
              <Icon size={13} className="text-[#FF6B00]" />
            </div>
          )}
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A] leading-tight truncate min-w-0">{dept.name}</h2>
          {subLinks.length > 0 && (
            <div className="ml-auto hidden lg:flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollSubBy(-320)}
                disabled={!subCanScrollPrev}
                aria-label="Scroll subcategories left"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-slate-600 hover:bg-[#F8FAFC] transition-colors disabled:opacity-40 disabled:pointer-events-none"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollSubBy(320)}
                disabled={!subCanScrollNext}
                aria-label="Scroll subcategories right"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-slate-600 hover:bg-[#F8FAFC] transition-colors disabled:opacity-40 disabled:pointer-events-none"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
        <div
          ref={subRailRef}
          className={`mp-rail mt-3 flex items-center gap-2 overflow-x-auto pb-1 snap-x snap-mandatory scroll-smooth overscroll-x-contain min-w-0 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${subLinks.length > 0 ? "lg:pr-24" : ""}`}
        >
          <button
            type="button"
            onClick={() => setSelectedSub(null)}
            aria-label={`View all ${dept.name} products`}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors ${!selectedSub ? "bg-[#FFF1F2] border-[#FF6B00] text-[#FF6B00]" : "bg-white border-[#E2E8F0] text-slate-700 hover:bg-[#F8FAFC] hover:border-[#F59E0B] hover:text-[#B45309]"}`}
          >
            All {dept.name.split(" ")[0]}
          </button>
          {subLinks.map((s) => (
            <button
              key={s.slug}
              type="button"
              onClick={() => setSelectedSub(s.slug)}
              aria-label={`Shop ${s.name}`}
              aria-pressed={isSubActive(s.slug)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors ${isSubActive(s.slug) ? "bg-[#FFF1F2] border-[#FF6B00] text-[#FF6B00] font-semibold" : "bg-white border-[#E2E8F0] text-slate-700 hover:bg-[#F8FAFC] hover:border-[#F59E0B] hover:text-[#B45309]"}`}
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>

      {/* MAIN ROW — promo banner LEFT · product carousel RIGHT */}
      <div className="px-5 py-4 flex flex-col lg:flex-row gap-5 items-stretch">
        {/* Left: category promotional banner (~20-21% width).
            An uploaded banner IS the design — no scrim or label over it;
            the "Shop {dept}" label shows only on the fallback gradient. */}
        <div className="flex-none lg:w-[21%] relative overflow-hidden rounded-xl min-h-[180px] lg:min-h-[220px]" style={{ background: "linear-gradient(135deg, #0F172A 0%, #1e293b 100%)" }}>
          <Link
            href={sideLink || `/marketplace/category/${dept.slug}`}
            aria-label={`Shop ${dept.name}`}
            className="block h-full w-full"
          >
            {promoImage ? (
              <>
                <img
                  src={marketImage(promoImage)}
                  alt={dept.name}
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none" }}
                />
                {!sideBanner && (
                  <>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                    <div className="absolute bottom-0 left-0 right-0 p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#FF6B00]">Shop</p>
                      <p className="text-sm font-semibold text-white leading-tight">{dept.name}</p>
                    </div>
                  </>
                )}
              </>
            ) : (
              <div className="absolute bottom-0 left-0 right-0 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#FF6B00]">Shop</p>
                <p className="text-sm font-semibold text-white leading-tight">{dept.name}</p>
              </div>
            )}
          </Link>
        </div>

        {/* Right: horizontal product row (~79-80% width) */}
        <div className="flex-1 min-w-0 relative overflow-hidden">
          <div className="relative block h-full w-full">
            <div
              className="mp-rail showcase-rail flex min-w-0 flex-1 gap-4 overflow-x-auto pb-1 snap-x snap-mandatory scroll-smooth overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              ref={railRef}
            >
              {shownProducts.map((p) => {
                const href = /^[0-9a-f-]{36}$/i.test(p.id) ? `/marketplace/product/${p.id}` : undefined
                return (
                  <div key={p.id} className="shrink-0 snap-start">
                    <ErrorBoundary fallback={<div className="w-48 shrink-0 snap-start" />}>
                      <CategoryProductCard
                        p={p}
                        onAdd={onAdd}
                        wished={wished}
                        onWish={onWish}
                        added={added}
                        href={href}
                      />
                    </ErrorBoundary>
                  </div>
                )
              })}
              {shownProducts.length === 0 && (
                <p className="flex items-center px-4 text-sm text-slate-500">
                  {selectedSub ? `No products in this subcategory yet.` : `No products in this category yet.`}
                </p>
              )}
            </div>
            {/* Desktop-only product rail arrows (touch swipes on mobile) */}
            {shownProducts.length > 3 && (
              <div className="pointer-events-none absolute inset-y-0 left-0 right-0 hidden lg:block">
                <button
                  type="button"
                  onClick={() => scrollBy(-360)}
                  disabled={!canScrollPrev}
                  aria-label={`Scroll ${dept.name} products left`}
                  className="pointer-events-auto absolute left-0 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#E2E8F0] bg-white/95 text-slate-700 shadow-md transition-opacity hover:text-[#FF6B00] disabled:opacity-0 disabled:pointer-events-none"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollBy(360)}
                  disabled={!canScrollNext}
                  aria-label={`Scroll ${dept.name} products right`}
                  className="pointer-events-auto absolute right-0 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#E2E8F0] bg-white/95 text-slate-700 shadow-md transition-opacity hover:text-[#FF6B00] disabled:opacity-0 disabled:pointer-events-none"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
