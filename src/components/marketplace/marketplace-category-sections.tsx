"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowLeftRight, ChevronLeft, ChevronRight, Eye, Heart,
  Package as PkgIcon, ShoppingCart, Cpu, Smartphone, Laptop,
  Wrench, Shirt, Baby, Hammer, Book, ShoppingBag, Clock, Sparkles, Monitor,
  Globe, CreditCard,
} from "lucide-react"
import type { MarketDepartment } from "@/lib/marketplace-categories"
import type { DemoProduct } from "@/lib/marketplace"
import { marketImage } from "@/lib/marketplace-images"
import { openQuickView } from "@/lib/marketplace-events"
import { readCompare, toggleCompareStored } from "@/lib/marketplace-compare"
import { MarketPrice } from "./market-price"
import { useSaleEnd } from "./sale-countdown"
import { useProductDiscount } from "./market-flags"
import { cleanProductTitle } from "@/lib/marketplace-copy"
import { ErrorBoundary } from "./error-boundary"

const DEPT_ICON_MAP: Record<string, any> = {
  Cpu, Smartphone, Laptop, Wrench, Shirt, Baby, Hammer, Book, ShoppingBag,
  Clock, Sparkles, Monitor, PkgIcon, Globe, CreditCard,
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
            className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center" aria-hidden>
            <PkgIcon className="h-8 w-8 text-slate-200" />
          </span>
        )}
        {showSale && (
          <span className="absolute left-1.5 top-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-[#F59E0B] text-[9px] font-extrabold text-[#0F172A] shadow-sm">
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
              className={`flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold shadow-[0_8px_24px_rgba(15,23,42,0.3)] backdrop-blur-sm transition-colors active:scale-[0.99] ${added[p.id] ? "bg-[#0B0F19]/95 text-white" : "bg-[#0F172A]/95 text-white hover:bg-[#F59E0B] hover:text-[#0F172A]"}`}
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
            className={`flex w-full items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold transition-colors active:scale-[0.99] ${added[p.id] ? "bg-[#0B0F19] text-white" : "bg-[#F6F7F9] text-[#0F172A] active:bg-[#F59E0B]"}`}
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
        <p title={p.name} className="line-clamp-2 text-[12px] font-semibold leading-tight text-[#0F172A] transition-colors group-hover:text-[#B45309]">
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
          <MarketPrice usd={p.price} className="text-[13px] font-extrabold tabular-nums text-[#0F172A]" />
          {showSale && oldPrice && (
            <MarketPrice usd={oldPrice} className="text-[10px] tabular-nums text-slate-400 line-through" />
          )}
        </div>
      </div>
      {href ? (
        <Link href={href} prefetch aria-label={p.name} className="absolute inset-0 z-0 rounded-xl focus:outline-none" />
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

// One category shopping section per major department:
// TOP ROW: category title left · carousel arrows far right
// MAIN ROW: subcategory menu LEFT (every sub visible, none cut off) ·
//           horizontal product row RIGHT
// Clicking a subcategory filters the products IN PLACE (no navigation); the
// arrow on a sub row opens that subcategory's page; the arrows scroll the rail.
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
  const [activeSub, setActiveSub] = useState<string>("")

  // Products strictly belonging to this department (by stored category).
  const deptProducts = useMemo(
    () => products.filter((p) => deptOf.get(p.id) === dept.slug),
    [products, deptOf, dept.slug]
  )
  // Inline subcategory filter — shows that sub's products right here.
  const shown = useMemo(
    () => (activeSub ? deptProducts.filter((p) => p.category === activeSub) : deptProducts),
    [deptProducts, activeSub]
  )

  const Icon = resolveDeptIcon(dept.icon)
  const promoImage = sideBanner || dept.banner_image || dept.image

  const [scrollLeft, setScrollLeft] = useState(0)
  const [canScrollPrev, setCanScrollPrev] = useState(false)
  const [canScrollNext, setCanScrollNext] = useState(false)

  // Update arrow enable/disable state on scroll and mount.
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
  }, [updateScrollState, shown.length])

  // Switching subcategory rewinds the rail and refreshes the arrow state.
  useEffect(() => {
    railRef.current?.scrollTo({ left: 0 })
    const t = setTimeout(updateScrollState, 50)
    return () => clearTimeout(t)
  }, [activeSub, updateScrollState])

  const scrollBy = (delta: number) => {
    const el = railRef.current
    if (!el) return
    el.scrollBy({ left: delta, behavior: "smooth" })
    setTimeout(updateScrollState, 300)
  }

  const subs = dept.subs || []

  return (
    <section aria-label={`Shop ${dept.name}`} className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
      {/* TOP ROW — title left, arrows far right */}
      <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {Icon && (
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F59E0B]/10 text-[#F59E0B]">
              <span className="flex items-center gap-2 px-1" style={{ color: "#FF6B00" }}>
                <Icon size={13} className="text-[#FF6B00]" />
              </span>
            </div>
          )}
          <h2 className="text-lg font-bold text-[#0F172A] leading-tight truncate min-w-0">{dept.name}</h2>
          <span className="hidden sm:inline text-xs text-slate-400">
            {shown.length > 0 ? `${shown.length} products` : ""}
          </span>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => scrollBy(-480)}
            disabled={!canScrollPrev}
            aria-label="Scroll products left"
            className={`shrink-0 flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-slate-600 hover:bg-[#F8FAFC] transition-colors disabled:opacity-40 disabled:pointer-events-none`}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollBy(480)}
            disabled={!canScrollNext}
            aria-label="Scroll products right"
            className={`shrink-0 flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-slate-600 hover:bg-[#F8FAFC] transition-colors disabled:opacity-40 disabled:pointer-events-none`}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* MAIN ROW — subcategory menu LEFT · product carousel RIGHT */}
      <div className="px-5 py-4 flex flex-col lg:flex-row gap-5 items-stretch">
        {/* Left column: promo banner + EVERY subcategory (none hidden/cut) */}
        <div className="flex-none lg:w-[21%] flex flex-col gap-3">
          <Link
            href={sideLink || `/marketplace/category/${dept.slug}`}
            aria-label={`Shop ${dept.name}`}
            className="relative block h-28 lg:h-32 overflow-hidden rounded-xl bg-[#F1F5F9]"
          >
            <img
              src={marketImage(promoImage)}
              alt={dept.name}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
          </Link>
          <nav aria-label={`${dept.name} subcategories`} className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => setActiveSub("")}
              aria-pressed={activeSub === ""}
              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-[12.5px] font-semibold transition-colors ${
                activeSub === ""
                  ? "border-[#FF6B00] bg-[#FFF1F2] text-[#B45309]"
                  : "border-[#E2E8F0] bg-white text-slate-700 hover:border-[#F59E0B] hover:text-[#B45309]"
              }`}
            >
              <span className="truncate">All {dept.name}</span>
              <span className="text-[10px] tabular-nums text-slate-400">{deptProducts.length}</span>
            </button>
            {subs.map((s) => {
              const n = deptProducts.filter((p) => p.category === s.slug).length
              return (
                <div key={s.slug} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveSub(s.slug)}
                    aria-pressed={activeSub === s.slug}
                    className={`flex flex-1 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-[12.5px] font-medium transition-colors ${
                      activeSub === s.slug
                        ? "border-[#FF6B00] bg-[#FFF1F2] text-[#B45309] font-semibold"
                        : "border-[#E2E8F0] bg-white text-slate-700 hover:border-[#F59E0B] hover:text-[#B45309]"
                    }`}
                  >
                    <span className="truncate">{s.name}</span>
                    <span className="text-[10px] tabular-nums text-slate-400">{n}</span>
                  </button>
                  <Link
                    href={`/marketplace/category/${s.slug}`}
                    aria-label={`Open ${s.name} category page`}
                    title={`Open ${s.name}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-slate-400 transition-colors hover:border-[#F59E0B] hover:text-[#B45309]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )
            })}
            <Link
              href={`/marketplace/category/${dept.slug}`}
              className="mt-1 flex items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11.5px] font-semibold text-slate-600 transition-colors hover:border-[#F59E0B] hover:text-[#B45309]"
            >
              View all {dept.name} <ChevronRight className="h-3 w-3" />
            </Link>
          </nav>
        </div>

        {/* Right: horizontal product row (filtered by the picked subcategory) */}
        <div className="flex-1 min-w-0 relative overflow-hidden">
          <div className="relative block h-full w-full">
            <div className="showcase-rail flex min-w-0 flex-1 gap-4 overflow-x-auto pb-1 snap-x snap-mandatory" ref={railRef}>
              {shown.map((p) => {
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
              {shown.length === 0 && (
                <p className="flex items-center px-4 text-sm text-slate-500">No products in this category yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
