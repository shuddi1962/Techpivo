"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Plus,
  Star,
  Timer,
  Zap,
} from "lucide-react"
import type { DemoProduct } from "@/lib/marketplace"
import type { PromoSlide, OccasionTileOverride } from "@/lib/marketplace-banners"
import { addToCart } from "@/lib/marketplace-cart"
import { openCartPopup } from "@/lib/marketplace-events"
import { marketImage } from "@/lib/marketplace-images"
import { cleanProductTitle } from "@/lib/marketplace-copy"
import { MarketPrice } from "./market-price"
import { useProductDiscount } from "./market-flags"

/* ------------------------------------------------------------------ */
/*  Shared bits                                                        */
/* ------------------------------------------------------------------ */

function useSecondsLeft(target: number): number {
  const [left, setLeft] = useState(() => Math.max(0, Math.round((target - Date.now()) / 1000)))
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, Math.round((target - Date.now()) / 1000))), 1000)
    return () => clearInterval(t)
  }, [target])
  return left
}

const pad = (n: number) => String(n).padStart(2, "0")

/** Next boundary of `hours` hours - keeps a rolling "deal window" alive. */
function nextWindowEnd(hours: number): number {
  const now = Date.now()
  const span = hours * 3600_000
  return now + (span - (now % span))
}

/** Swipeable rail with desktop chevrons + touch scrolling everywhere.
 *  `autoMs` gently auto-advances the rail (pausing on hover/touch/focus) so
 *  the deals keep moving on their own without fighting the shopper. */
function SwipeRail({
  railRef,
  children,
  className = "",
  step = 280,
  label,
  autoMs = 0,
}: {
  railRef: { current: HTMLDivElement | null }
  children: React.ReactNode
  className?: string
  step?: number
  label: string
  autoMs?: number
}) {
  const pausedRef = useRef(false)
  const pauseUntilRef = useRef(0)
  useEffect(() => {
    if (!autoMs || autoMs < 1500) return
    const el = railRef.current
    if (!el) return
    const now = () => Date.now()
    const paused = () => pausedRef.current || now() < pauseUntilRef.current
    const pause = () => {
      pausedRef.current = true
    }
    const resume = () => {
      pausedRef.current = false
    }
    const touchPause = () => {
      pausedRef.current = true
      pauseUntilRef.current = now() + 2500 // keep auto-scroll paused 2.5s after any touch
    }
    el.addEventListener("pointerenter", pause)
    el.addEventListener("pointerleave", resume)
    el.addEventListener("touchstart", touchPause, { passive: true })
    el.addEventListener("touchend", resume)
    el.addEventListener("focusin", pause)
    el.addEventListener("focusout", resume)
    const t = setInterval(() => {
      if (paused()) return
      const max = el.scrollWidth - el.clientWidth
      if (max <= 0) return
      const next = el.scrollLeft + step
      el.scrollTo({ left: next >= max - 4 ? 0 : next, behavior: "smooth" })
    }, autoMs)
    return () => {
      clearInterval(t)
      el.removeEventListener("pointerenter", pause)
      el.removeEventListener("pointerleave", resume)
      el.removeEventListener("touchstart", touchPause)
      el.removeEventListener("touchend", resume)
      el.removeEventListener("focusin", pause)
      el.removeEventListener("focusout", resume)
    }
  }, [autoMs, step, railRef])
  const scrollBy = (dir: 1 | -1) => {
    railRef.current?.scrollBy({ left: dir * step, behavior: "smooth" })
  }
  return (
    <div className={`group/rail relative min-w-0 ${className}`}>
      <div
        ref={railRef as React.Ref<HTMLDivElement>}
        aria-label={label}
        className="mp-rail flex min-w-0 gap-3 overflow-x-auto pb-1 snap-x scroll-smooth overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
        {/* scroll-fade hints on mobile so shoppers know more cards exist */}
        <div className="w-1 flex-shrink-0" />
      </div>
      <div className="absolute inset-x-0 bottom-0 h-2 pointer-events-none bg-gradient-to-t from-white via-transparent to-transparent sm:hidden" />
      <button
        type="button"
        aria-label={`Scroll ${label} left`}
        onClick={() => scrollBy(-1)}
        className="absolute -left-2 top-[38%] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md opacity-40 group-hover/rail:opacity-100 transition-opacity md:opacity-60 md:group-hover/rail:opacity-100"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        aria-label={`Scroll ${label} right`}
        onClick={() => scrollBy(1)}
        className="absolute -right-2 top-[38%] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md opacity-40 group-hover/rail:opacity-100 transition-opacity md:opacity-60 md:group-hover/rail:opacity-100"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  )
}

function StarRow({ rating, reviews, tone = "#F59E0B" }: { rating: number; reviews: number; tone?: string }) {
  const full = Math.round(rating)
  return (
    <div className="flex items-center gap-1 min-w-0">
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            className="h-3 w-3 shrink-0"
            style={{ color: i <= full ? tone : "#E2E8F0", fill: i <= full ? tone : "transparent" }}
          />
        ))}
      </div>
      {reviews > 0 && (
        <span className="text-[10px] text-slate-400 font-medium tabular-nums truncate">({reviews})</span>
      )}
    </div>
  )
}

function LetterChip({ name, className = "" }: { name: string; className?: string }) {
  const letter = (name || "?").trim().charAt(0).toUpperCase() || "?"
  return (
    <span
      className={`flex items-center justify-center text-white font-semibold ${className}`}
      style={{ background: "linear-gradient(135deg,#0F172A,#334155)" }}
      aria-hidden
    >
      {letter}
    </span>
  )
}

function discountPctOf(p: DemoProduct, pct: number): number {
  if (pct > 0) return Math.round(pct)
  const old = Number(p.oldPrice || 0)
  const now = Number(p.price || 0)
  if (old > now && now > 0) return Math.round((1 - now / old) * 100)
  return 0
}

/* ------------------------------------------------------------------ */
/*  Section 1 - Flash Sales band (crimson takeover + deal cards)        */
/* ------------------------------------------------------------------ */

function FlashCard({ p, onAdd }: { p: DemoProduct; onAdd?: (id: string) => void }) {
  const d = useProductDiscount(p, p.id)
  const pct = d.pct
  const title = cleanProductTitle(p.name) || p.name
  const handleAdd = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    if (onAdd) onAdd(p.id)
    else {
      addToCart(p.id, 1)
      openCartPopup(p.id)
    }
  }
  return (
    <article className="w-[164px] sm:w-[192px] shrink-0 snap-start rounded-xl bg-white overflow-hidden flex flex-col">
      <div className="relative aspect-square bg-white overflow-hidden cursor-pointer group">
        <Link
          href={`/marketplace/product/${p.id}`}
          className="block h-full w-full"
          aria-label={title}
        >
          {p.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={marketImage(p.image)}
              alt={title}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
              onError={(e) => { e.currentTarget.style.display = "none" }}
            />
          ) : (
            <LetterChip name={title} className="h-full w-full text-3xl" />
          )}
        </Link>
        <button
          type="button"
          onClick={handleAdd}
          aria-label={`Add ${title} to cart`}
          className="absolute top-2 right-2 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-[#111827]/85 text-white shadow-md transition-transform hover:scale-110 active:scale-95"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
      <div className="bg-[#FBEFE2] px-2 py-1 text-center text-[10px] font-medium text-[#8A5A2B]">
        {p.stockLeft ? `${p.stockLeft} items in stock` : "In stock"}
      </div>
      <div className="flex flex-1 flex-col gap-1 px-2.5 pt-2 pb-3">
        <p className="text-[11.5px] leading-snug text-[#1F2937] font-normal line-clamp-2 min-h-[2.4em]">{title}</p>
        <StarRow rating={p.rating} reviews={p.reviews} />
        <div className="mt-auto flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <MarketPrice usd={p.price} className="text-[15px] font-bold text-[#111827] tabular-nums" />
          {pct > 0 && d.oldPrice != null && (
            <MarketPrice usd={d.oldPrice} className="text-[10px] text-slate-400 line-through tabular-nums" />
          )}
          {pct > 0 && (
            <span className="rounded-md bg-[#16A34A] px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">-{pct}%</span>
          )}
        </div>
      </div>
    </article>
  )
}

export function FlashSalesBand({
  products,
  href = "/marketplace/deals",
  title = "Flash Sales",
  seeAllText = "See All",
  endAt,
  maxProducts = 10,
  onAdd,
}: {
  products: DemoProduct[]
  href?: string
  title?: string
  seeAllText?: string
  /** ISO datetime the countdown runs to. "" = rolling 6-hour window. */
  endAt?: string
  /** Max cards to render. */
  maxProducts?: number
  onAdd?: (id: string) => void
}) {
  const railRef = useRef<HTMLDivElement>(null)
  const target = endAt ? Date.parse(endAt) : nextWindowEnd(6)
  const left = useSecondsLeft(target)
  const items = useMemo(() => {
    const withDeal = products.filter((p) => Number(p.oldPrice || 0) > Number(p.price || 0))
    return [...withDeal]
      .sort((a, b) => discountPctOf(b, 0) - discountPctOf(a, 0))
      .slice(0, maxProducts)
  }, [products, maxProducts])
  if (items.length === 0) return null

  const h = pad(Math.floor(left / 3600))
  const m = pad(Math.floor((left % 3600) / 60))
  const s = pad(left % 60)

  return (
    <section aria-label={title} className="w-full">
      <div className="rounded-2xl bg-[#C4183E] px-3 py-4 sm:px-6 sm:py-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="text-[21px] sm:text-[26px] font-bold tracking-tight text-white">{title}</h2>
          <span
            role="timer"
            aria-label={`Flash sale ends in ${h} hours ${m} minutes ${s} seconds`}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold tabular-nums text-[#111827] shadow-sm"
          >
            <Clock className="h-3.5 w-3.5 text-[#C4183E]" />
            {h}h : {m}m : {s}s
          </span>
          <Link
            href={href}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-[#C4183E] shadow-sm transition-colors hover:bg-white/90"
          >
            {seeAllText}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <SwipeRail railRef={railRef} label="flash sale products" step={210} autoMs={5000}>
          {items.map((p) => (
            <FlashCard key={p.id} p={p} onAdd={onAdd} />
          ))}
        </SwipeRail>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/*  Section 2 - Holiday / occasion tiles carousel                      */
/* ------------------------------------------------------------------ */

interface OccasionTile {
  key: string
  eyebrow?: string
  title: string
  sub?: string
  bg: string
  href: string
  layout: "hero" | "grid"
  deptSlug?: string
}

const OCCASION_TILES: OccasionTile[] = [
  {
    key: "gifts",
    eyebrow: "Shop gifts by category",
    title: "Holiday deals for all",
    bg: "linear-gradient(160deg,#E5232B 0%,#B01230 100%)",
    href: "/marketplace/shop",
    layout: "hero",
    deptSlug: "home-garden",
  },
  {
    key: "decor",
    title: "Holiday decor for every room",
    bg: "linear-gradient(160deg,#B01E2E 0%,#7E0F22 100%)",
    href: "/marketplace/category/home-garden",
    layout: "grid",
    deptSlug: "home-garden",
  },
  {
    key: "deals",
    eyebrow: "Shop holiday deals",
    title: "Up to 45% off 4+ star gifts",
    bg: "linear-gradient(160deg,#C8202F 0%,#93101F 100%)",
    href: "/marketplace/deals",
    layout: "hero",
    deptSlug: "watches-jewelry",
  },
  {
    key: "beauty",
    eyebrow: "Shop all beauty & care",
    title: "Upgrade your routine",
    bg: "linear-gradient(160deg,#EC4899 0%,#F9A8D4 100%)",
    href: "/marketplace/category/beauty-personal-care",
    layout: "hero",
    deptSlug: "beauty-personal-care",
  },
  {
    key: "toys",
    title: "Shop toys for kids",
    bg: "linear-gradient(160deg,#3B82F6 0%,#93C5FD 100%)",
    href: "/marketplace/category/baby-kids",
    layout: "hero",
    deptSlug: "baby-kids",
  },
  {
    key: "him",
    eyebrow: "Top gifts",
    title: "Gifts for him",
    bg: "linear-gradient(160deg,#14532D 0%,#0B3A20 100%)",
    href: "/marketplace/category/mens-clothing",
    layout: "hero",
    deptSlug: "mens-clothing",
  },
]

export const OCCASION_TILE_KEYS = OCCASION_TILES.map((t) => t.key)

function OccasionTileCard({
  tile,
  imgs,
}: {
  tile: OccasionTile
  imgs: string[]
}) {
  return (
    <Link
      href={tile.href}
      className="group relative block h-[310px] w-[196px] sm:h-[340px] sm:w-[235px] shrink-0 snap-start overflow-hidden rounded-2xl shadow-sm transition-transform hover:-translate-y-0.5"
      style={{ background: tile.bg }}
    >
      <div className="relative z-10 p-4">
        {tile.eyebrow && (
          <p className="text-[11px] font-medium text-white/90 leading-tight">{tile.eyebrow}</p>
        )}
        <h3 className={`text-white font-bold leading-[1.15] ${tile.eyebrow ? "mt-1" : ""} text-[20px]`}>
          {tile.title}
        </h3>
        {tile.sub && <p className="mt-1 text-[12px] font-normal text-white/85">{tile.sub}</p>}
      </div>
      {tile.layout === "grid" ? (
        <div className="absolute bottom-3 left-3 right-3 grid grid-cols-2 gap-2">
          {imgs.slice(0, 4).map((img, i) => (
            <div key={i} className="aspect-square overflow-hidden rounded-lg bg-white/95">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={marketImage(img)}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                onError={(e) => { e.currentTarget.style.display = "none" }}
              />
            </div>
          ))}
          {imgs.length === 0 && <LetterChip name={tile.title} className="aspect-square rounded-lg text-2xl" />}
        </div>
      ) : (
        <div className="absolute bottom-0 left-0 right-0 h-[52%]">
          {imgs[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={marketImage(imgs[0])}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              onError={(e) => { e.currentTarget.style.display = "none" }}
            />
          ) : (
            <LetterChip name={tile.title} className="h-full w-full text-4xl opacity-90" />
          )}
          <div className="absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-black/25 to-transparent" />
        </div>
      )}
    </Link>
  )
}

export function OccasionTilesRail({
  products,
  links,
  tiles: tileOverrides,
  picked,
}: {
  products: DemoProduct[]
  /** Admin override: tile key -> destination URL. */
  links?: Record<string, string>
  /** Admin override: tile key -> text/colour/photo/visibility edits. */
  tiles?: Record<string, OccasionTileOverride>
  /** Resolved photos of the admin-picked products per tile key. */
  picked?: Record<string, string[]>
}) {
  const railRef = useRef<HTMLDivElement>(null)
  const merged = useMemo(() => {
    const out: Array<{ tile: OccasionTile; imgs: string[] }> = []
    for (const t of OCCASION_TILES) {
      const o = tileOverrides?.[t.key]
      if (o && o.enabled === false) continue
      const tile: OccasionTile = {
        ...t,
        href: (links?.[t.key] || "").trim() || t.href,
        eyebrow: o && o.eyebrow !== undefined ? o.eyebrow : t.eyebrow,
        title: o && o.title !== undefined && o.title.trim() ? o.title : t.title,
        sub: o && o.sub !== undefined ? o.sub : t.sub,
        layout: o?.layout === "grid" || o?.layout === "hero" ? o.layout : t.layout,
        bg:
          o?.bg1 && o?.bg2
            ? `linear-gradient(160deg, ${o.bg1} 0%, ${o.bg2} 100%)`
            : o?.bg1
              ? `linear-gradient(160deg, ${o.bg1} 0%, ${o.bg1} 100%)`
              : t.bg,
      }
      // Photos: admin-picked products first (their live photos), then pinned
      // URL overrides, then the automatic catalogue pool for the department.
      let imgs = (picked?.[t.key] || []).filter(Boolean)
      if (imgs.length === 0) imgs = (o?.images || []).filter(Boolean)
      if (imgs.length === 0) {
        const byDept = products.filter((p) => p.category_slug === t.deptSlug && p.image)
        const fallback = products.filter((p) => p.image)
        imgs = (byDept.length ? byDept : fallback).slice(0, 4).map((p) => p.image)
      }
      out.push({ tile, imgs: imgs.slice(0, 4) })
    }
    return out
  }, [products, links, tileOverrides, picked])
  if (merged.length === 0) return null

  return (
    <section aria-label="Shop by occasion" className="w-full">
      <SwipeRail railRef={railRef} label="occasion deals" step={260} autoMs={6500}>
        {merged.map(({ tile, imgs }) => (
          <OccasionTileCard key={tile.key} tile={tile} imgs={imgs} />
        ))}
      </SwipeRail>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/*  Section 3 - Lightning Deals + Clearance Deals                      */
/* ------------------------------------------------------------------ */

function DealCard({ p, tone }: { p: DemoProduct; tone: "lightning" | "clearance" }) {
  const d = useProductDiscount(p, p.id)
  const pct = discountPctOf(p, d.pct)
  const title = cleanProductTitle(p.name) || p.name
  const priceCls = tone === "lightning" ? "text-[#EA580C]" : "text-[#DC2626]"
  return (
    <article className="w-[152px] sm:w-full shrink-0 snap-start min-w-0">
      <div className="relative aspect-square overflow-hidden rounded-lg bg-[#F8FAFC]">
        {p.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={marketImage(p.image)}
            alt={title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
            onError={(e) => { e.currentTarget.style.display = "none" }}
          />
        ) : (
          <LetterChip name={title} className="h-full w-full text-2xl" />
        )}
        {tone === "lightning" && p.stockLeft === 1 && (
          <span className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#111827]/85 px-2.5 py-1 text-[10px] font-semibold text-white shadow">
            Only 1 left
          </span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-1.5">
        <MarketPrice usd={p.price} className={`text-[15px] font-bold tabular-nums ${priceCls}`} />
        {pct > 0 && d.oldPrice != null && (
          <MarketPrice usd={d.oldPrice} className="text-[11px] text-slate-400 line-through tabular-nums" />
        )}
      </div>
      {tone === "clearance" && (
        <div className="mt-1.5">
          <StarRow rating={p.rating} reviews={p.reviews} tone="#DC2626" />
        </div>
      )}
    </article>
  )
}

function DealPanel({
  products,
  tone,
  title,
  href,
  limitedText,
  countdownHours = 3,
  maxProducts = 6,
}: {
  products: DemoProduct[]
  tone: "lightning" | "clearance"
  title: string
  href: string
  limitedText: string
  /** Rolling countdown duration in hours from page load. */
  countdownHours?: number
  /** Max cards to render. */
  maxProducts?: number
}) {
  const railRef = useRef<HTMLDivElement>(null)
  const endAt = useMemo(() => nextWindowEnd(countdownHours), [])
  const left = useSecondsLeft(endAt)
  const total = countdownHours * 3600
  const dd = pad(Math.floor(left / 86400))
  const hh = pad(Math.floor((left % 86400) / 3600))
  const mm = pad(Math.floor((left % 3600) / 60))
  const ss = pad(left % 60)
  const fillPct = Math.max(4, Math.min(100, Math.round((left / total) * 100)))
  const accent = tone === "lightning" ? "#F97316" : "#DC2626"
  const Icon = tone === "lightning" ? Zap : Flame

  const shown = products.slice(0, maxProducts)

  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2
          className={`flex items-center gap-1.5 text-[16px] font-bold uppercase tracking-wide text-[${accent}] ${tone === "lightning" ? "italic" : ""}`}
          style={{ color: accent }}
        >
          <Icon className="h-4 w-4" style={{ color: accent, fill: accent }} />
          {title}
        </h2>
        <Link
          href={href}
          className="inline-flex items-center gap-0.5 text-[12px] font-medium text-slate-500 transition-colors hover:text-[#FF6B00]"
        >
          {limitedText}
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <SwipeRail railRef={railRef} label={`${title} products`} step={330} autoMs={5500} className="[&>div:first-child]:gap-3">
        {shown.map((p) => (
          <div key={p.id} className="w-[152px] shrink-0 snap-start sm:w-[calc((100%-1.5rem)/3)]">
            <DealCard p={p} tone={tone} />
            {tone === "lightning" && (
              <div className="mt-2 flex items-center gap-1.5">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full transition-all" style={{ width: `${fillPct}%`, background: accent }} />
                </div>
                <Timer className="h-3 w-3 shrink-0 text-slate-500" />
                <span
                  role="timer"
                  aria-label={`Deal ends in ${dd} days ${hh} hours`}
                  className="text-[10px] font-medium tabular-nums text-slate-500"
                >
                  {dd}:{hh}:{mm}:{ss}
                </span>
              </div>
            )}
          </div>
        ))}
      </SwipeRail>
    </div>
  )
}

export function DealBands({
  products,
  lightning,
  clearance,
  lightningItems,
  clearanceItems,
}: {
  products: DemoProduct[]
  lightning?: { enabled: boolean; title: string; link: string; limitedText: string; countdownHours?: number; maxProducts?: number }
  clearance?: { enabled: boolean; title: string; link: string; limitedText: string; countdownHours?: number; maxProducts?: number }
  /** Pre-picked, disjoint item lists (a product never repeats across the
      Flash band / Lightning / Clearance). When omitted the panels derive
      their own split from `products`. */
  lightningItems?: DemoProduct[]
  clearanceItems?: DemoProduct[]
}) {
  // Rolling window keeps both countdown bars plausible at any hour.

  const showLightning = lightning?.enabled !== false
  const showClearance = clearance?.enabled !== false

  const [lightningDerived, clearanceDerived] = useMemo(() => {
    const deals = products
      .filter((p) => Number(p.oldPrice || 0) > Number(p.price || 0))
      .sort((a, b) => discountPctOf(b, 0) - discountPctOf(a, 0))
    const light = deals.slice(0, 6)
    const clear = [...deals].reverse().slice(0, 6)
    return [light, clear.length ? clear : light]
  }, [products])
  const lightningShown = lightningItems && lightningItems.length > 0 ? lightningItems : lightningDerived
  const clearanceShown = clearanceItems && clearanceItems.length > 0 ? clearanceItems : clearanceDerived
  if (products.length === 0 && (!lightningItems || lightningItems.length === 0)) return null
  if (!showLightning && !showClearance) return null

  return (
    <section aria-label="Lightning and clearance deals" className="grid w-full grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2">
      {showLightning && (
        <DealPanel
          products={lightningShown}
          tone="lightning"
          title={lightning?.title || "Lightning Deals"}
          href={lightning?.link || "/marketplace/deals"}
          limitedText={lightning?.limitedText || "Limited-time offers"}
          countdownHours={lightning?.countdownHours}
          maxProducts={lightning?.maxProducts}
        />
      )}
      {showClearance && (
        <DealPanel
          products={clearanceShown}
          tone="clearance"
          title={clearance?.title || "Clearance Deals"}
          href={clearance?.link || "/marketplace/deals"}
          limitedText={clearance?.limitedText || "Limited stock"}
          countdownHours={clearance?.countdownHours}
          maxProducts={clearance?.maxProducts}
        />
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/*  Section 4 - Promotional category banner carousel (Image 2)        */
/* ------------------------------------------------------------------ */

function PromoProductChip({ p }: { p: DemoProduct }) {
  const d = useProductDiscount(p, p.id)
  const pct = discountPctOf(p, d.pct)
  return (
    <Link
      href={`/marketplace/product/${p.id}`}
      className="flex flex-col gap-1"
    >
      <span className="relative block aspect-square overflow-hidden rounded-lg bg-[#F8FAFC] shrink-0">
        {p.image ? (
          <img
            src={marketImage(p.image)}
            alt={p.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
            onError={(e) => { e.currentTarget.style.display = "none" }}
          />
        ) : (
          <LetterChip name={p.name} className="h-full w-full text-xl" />
        )}
        {pct > 0 && (
          <span className="absolute right-1 top-1 z-10 rounded-full bg-[#16A34A] px-1.5 py-0.5 text-[9px] font-semibold text-white">-{pct}%</span>
        )}
      </span>
      <span className="text-[10px] font-medium text-slate-700 line-clamp-1">{cleanProductTitle(p.name) || p.name}</span>
    </Link>
  )
}

export function PromoCarousel({
  slides,
  products,
  title = "Shop by category",
  link = "/marketplace/shop",
  autoplay = true,
  intervalSec = 6,
}: {
  slides: PromoSlide[]
  /** Live catalogue pool used to resolve slide product ids. */
  products: DemoProduct[]
  title?: string
  link?: string
  autoplay?: boolean
  intervalSec?: number
}) {
  const railRef = useRef<HTMLDivElement>(null)
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const items = useMemo(
    () => (slides || []).filter((s) => s.enabled !== false).sort((a, b) => a.order - b.order),
    [slides]
  )
  if (items.length === 0) return null

  return (
    <section aria-label={title} className="w-full">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[20px] sm:text-[24px] font-bold tracking-tight text-[#0F172A]">{title}</h2>
        <Link
          href={link}
          className="inline-flex items-center gap-1 text-[12px] font-semibold text-slate-600 hover:text-[#FF6B00]"
        >
          View all
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <SwipeRail
        railRef={railRef}
        label="promotional slides"
        step={320}
        autoMs={autoplay ? Math.max(2, intervalSec) * 1000 : 0}
      >
        {items.map((s) => (
          <PromoSlideCard key={s.id} s={s} byId={byId} />
        ))}
      </SwipeRail>
    </section>
  )
}

function PromoSlideCard({ s, byId }: { s: PromoSlide; byId: Map<string, DemoProduct> }) {
  const external = /^https?:\/\//i.test(s.link)
  const ctaExternal = /^https?:\/\//i.test(s.ctaLink)
  // Banner style: a colour takeover (Image 1) or the photo banner (default).
  const STYLE_COLORS: Record<string, string> = {
    red: "#E11D2E",
    crimson: "#B91C3B",
    pink: "#EC4899",
    blue: "#3B82F6",
    green: "#166534",
    navy: "#0F172A",
  }
  const colorStyle = s.color || (s.style && s.style !== "image" ? STYLE_COLORS[s.style] : null)
  return (
    <Link
      href={s.link}
      {...(external ? { target: "_blank", rel: "noopener sponsored" } : {})}
      className="group relative block shrink-0 snap-start overflow-hidden rounded-2xl shadow-sm border border-[#E2E8F0] bg-white transition-transform hover:-translate-y-1 hover:shadow-[0_16px_40px_-16px_rgba(15,23,42,0.2)]"
      style={{ width: 300, minWidth: 300 }}
    >
      {colorStyle ? (
        <div className="relative px-4 pb-6 pt-4" style={{ backgroundColor: colorStyle }}>
          {s.sub && <p className="text-[11px] font-semibold text-white/85">{s.sub}</p>}
          <h3 className="mt-1 text-white font-bold text-[18px] leading-tight">{s.heading}</h3>
        </div>
      ) : (
        <div className="relative aspect-[4/3] overflow-hidden">
          {s.image ? (
            <img
              src={marketImage(s.image)}
              alt={s.heading}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              onError={(e) => { e.currentTarget.style.display = "none" }}
            />
          ) : (
            <div className="h-full w-full bg-slate-100 flex items-center justify-center">
              <LetterChip name={s.heading} className="text-4xl" />
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#0F172A]/80 to-transparent" />
          {(s.heading || s.sub) && (
            <div className="absolute left-3 right-3 bottom-3 z-10">
              {s.heading && (
                <h3 className="text-white font-bold text-[16px] sm:text-[18px] leading-tight">{s.heading}</h3>
              )}
              {s.sub && <p className="mt-0.5 text-[11px] text-white/90 font-medium">{s.sub}</p>}
            </div>
          )}
        </div>
      )}
      <div className="p-3 pt-2">
        {!colorStyle && s.description && <p className="text-[11px] text-slate-500 line-clamp-2 mb-2">{s.description}</p>}
        {s.products.length > 0 && (
          <div className="grid grid-cols-2 gap-2 mb-2">
            {s.products
              .map((id) => byId.get(id))
              .filter(Boolean)
              .slice(0, 4)
              .map((p) => (
                <PromoProductChip key={p!.id} p={p!} />
              ))}
          </div>
        )}
        <div className="mt-2 flex items-center justify-between">
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); window.location.assign(s.ctaLink || s.link) }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#FF6B00] bg-white px-3 py-1.5 text-[11px] font-bold text-[#FF6B00] hover:bg-[#FF6B00] hover:text-white transition-colors"
          >
            {s.ctaText || "Shop now"}
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </Link>
  )
}
