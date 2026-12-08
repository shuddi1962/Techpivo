"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowRight,
  ChevronRight,
  Clock,
  Flame,
  Plus,
  Star,
  Timer,
  Zap,
} from "lucide-react"
import type { DemoProduct } from "@/lib/marketplace"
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
      className={`flex items-center justify-center text-white font-extrabold ${className}`}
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

function FlashCard({ p }: { p: DemoProduct }) {
  const d = useProductDiscount(p, p.id)
  const pct = discountPctOf(p, d.pct)
  const title = cleanProductTitle(p.name) || p.name
  return (
    <article className="w-[168px] sm:w-[192px] shrink-0 snap-start rounded-xl bg-white overflow-hidden flex flex-col">
      <div className="relative aspect-square bg-white overflow-hidden">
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
        <button
          type="button"
          aria-label={`Add ${title} to cart`}
          className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-[#111827]/85 text-white shadow-md transition-transform hover:scale-110 active:scale-95"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
      <div className="bg-[#FBEFE2] px-2 py-1 text-center text-[10px] font-semibold text-[#8A5A2B]">
        {p.stockLeft ? `${p.stockLeft} items in stock` : "In stock"}
      </div>
      <div className="flex flex-1 flex-col gap-1 px-2.5 pt-2 pb-3">
        <p className="text-[11.5px] leading-snug text-[#1F2937] font-medium line-clamp-2 min-h-[2.4em]">{title}</p>
        <StarRow rating={p.rating} reviews={p.reviews} />
        <div className="mt-auto flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <MarketPrice usd={p.price} className="text-[15px] font-extrabold text-[#111827] tabular-nums" />
          {pct > 0 && d.oldPrice != null && (
            <MarketPrice usd={d.oldPrice} className="text-[10px] text-slate-400 line-through tabular-nums" />
          )}
          {pct > 0 && (
            <span className="rounded-md bg-[#16A34A] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">-{pct}%</span>
          )}
        </div>
      </div>
    </article>
  )
}

export function FlashSalesBand({ products, href = "/marketplace/deals" }: { products: DemoProduct[]; href?: string }) {
  const endAt = useMemo(() => nextWindowEnd(6), [])
  const left = useSecondsLeft(endAt)
  const items = useMemo(() => {
    const withDeal = products.filter((p) => Number(p.oldPrice || 0) > Number(p.price || 0))
    return [...withDeal]
      .sort((a, b) => discountPctOf(b, 0) - discountPctOf(a, 0))
      .slice(0, 10)
  }, [products])
  if (items.length === 0) return null

  const h = pad(Math.floor(left / 3600))
  const m = pad(Math.floor((left % 3600) / 60))
  const s = pad(left % 60)

  return (
    <section aria-label="Flash Sales" className="w-full">
      <div className="rounded-2xl bg-[#C4183E] px-4 py-4 sm:px-6 sm:py-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-white">Flash Sales</h2>
          <span
            role="timer"
            aria-label={`Flash sale ends in ${h} hours ${m} minutes ${s} seconds`}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-extrabold tabular-nums text-[#111827] shadow-sm"
          >
            <Clock className="h-3.5 w-3.5 text-[#C4183E]" />
            {h}h : {m}m : {s}s
          </span>
          <Link
            href={href}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-bold text-[#C4183E] shadow-sm transition-colors hover:bg-white/90"
          >
            See All
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="flex gap-2.5 overflow-x-auto pb-1 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {items.map((p) => (
            <FlashCard key={p.id} p={p} />
          ))}
        </div>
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
      className="group relative block h-[320px] w-[205px] sm:h-[340px] sm:w-[235px] shrink-0 snap-start overflow-hidden rounded-2xl shadow-sm transition-transform hover:-translate-y-0.5"
      style={{ background: tile.bg }}
    >
      <div className="relative z-10 p-4">
        {tile.eyebrow && (
          <p className="text-[11px] font-semibold text-white/90 leading-tight">{tile.eyebrow}</p>
        )}
        <h3 className={`text-white font-extrabold leading-[1.15] ${tile.eyebrow ? "mt-1" : ""} text-[21px]`}>
          {tile.title}
        </h3>
        {tile.sub && <p className="mt-1 text-[12px] font-medium text-white/85">{tile.sub}</p>}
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

export function OccasionTilesRail({ products }: { products: DemoProduct[] }) {
  const railRef = useRef<HTMLDivElement>(null)
  const imgsByTile = useMemo(() => {
    const out = new Map<string, string[]>()
    for (const tile of OCCASION_TILES) {
      const byDept = products.filter((p) => p.category_slug === tile.deptSlug && p.image)
      const fallback = products.filter((p) => p.image)
      out.set(tile.key, (byDept.length ? byDept : fallback).slice(0, 4).map((p) => p.image))
    }
    return out
  }, [products])
  if (products.length === 0) return null

  const scrollBy = (dir: 1 | -1) => {
    railRef.current?.scrollBy({ left: dir * 260, behavior: "smooth" })
  }

  return (
    <section aria-label="Shop by occasion" className="relative w-full">
      <div
        ref={railRef}
        className="flex gap-3 overflow-x-auto pb-1 snap-x scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {OCCASION_TILES.map((tile) => (
          <OccasionTileCard key={tile.key} tile={tile} imgs={imgsByTile.get(tile.key) || []} />
        ))}
      </div>
      <button
        type="button"
        aria-label="Scroll occasions right"
        onClick={() => scrollBy(1)}
        className="absolute -right-1 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md transition-colors hover:text-[#FF6B00] md:flex"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/*  Section 3 - Lightning Deals + Clearance Deals                      */
/* ------------------------------------------------------------------ */

function LightningCard({ p }: { p: DemoProduct }) {
  const d = useProductDiscount(p, p.id)
  const pct = discountPctOf(p, d.pct)
  const title = cleanProductTitle(p.name) || p.name
  return (
    <article className="min-w-0">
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
        {p.stockLeft === 1 && (
          <span className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#111827]/85 px-2.5 py-1 text-[10px] font-bold text-white shadow">
            Only 1 left
          </span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-1.5">
        <MarketPrice usd={p.price} className="text-[15px] font-extrabold text-[#EA580C] tabular-nums" />
        {pct > 0 && d.oldPrice != null && (
          <MarketPrice usd={d.oldPrice} className="text-[11px] text-slate-400 line-through tabular-nums" />
        )}
      </div>
    </article>
  )
}

function ClearanceCard({ p }: { p: DemoProduct }) {
  const d = useProductDiscount(p, p.id)
  const pct = discountPctOf(p, d.pct)
  const title = cleanProductTitle(p.name) || p.name
  return (
    <article className="min-w-0">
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
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-1.5">
        <MarketPrice usd={p.price} className="text-[15px] font-extrabold text-[#DC2626] tabular-nums" />
        {pct > 0 && d.oldPrice != null && (
          <MarketPrice usd={d.oldPrice} className="text-[11px] text-slate-400 line-through tabular-nums" />
        )}
      </div>
      <div className="mt-1.5">
        <StarRow rating={p.rating} reviews={p.reviews} tone="#DC2626" />
      </div>
    </article>
  )
}

export function DealBands({ products }: { products: DemoProduct[] }) {
  // Rolling 3-day window keeps both countdown bars plausible at any hour.
  const endAt = useMemo(() => Date.now() + (3 * 86400 + 18 * 3600 + 4 * 60 + 36) * 1000, [])
  const left = useSecondsLeft(endAt)
  const total = 3 * 86400 + 18 * 3600 + 4 * 60 + 36

  const [lightning, clearance] = useMemo(() => {
    const deals = products
      .filter((p) => Number(p.oldPrice || 0) > Number(p.price || 0))
      .sort((a, b) => discountPctOf(b, 0) - discountPctOf(a, 0))
    const light = deals.slice(0, 3)
    const clear = [...deals].reverse().slice(0, 3)
    return [light, clear.length ? clear : light]
  }, [products])
  if (products.length === 0) return null

  const dd = pad(Math.floor(left / 86400))
  const hh = pad(Math.floor((left % 86400) / 3600))
  const mm = pad(Math.floor((left % 3600) / 60))
  const ss = pad(left % 60)
  const fillPct = Math.max(4, Math.min(100, Math.round((left / total) * 100)))

  return (
    <section aria-label="Lightning and clearance deals" className="grid w-full gap-6 md:grid-cols-2">
      {/* Lightning deals */}
      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-1.5 text-[17px] font-extrabold uppercase italic tracking-wide text-[#F97316]">
            <Zap className="h-4 w-4 fill-[#F97316] text-[#F97316]" />
            Lightning Deals
          </h2>
          <Link
            href="/marketplace/deals"
            className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-slate-500 transition-colors hover:text-[#FF6B00]"
          >
            Limited-time offers
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {lightning.map((p) => (
            <div key={p.id}>
              <LightningCard p={p} />
              <div className="mt-2 flex items-center gap-1.5">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-[#F97316] transition-all" style={{ width: `${fillPct}%` }} />
                </div>
                <Timer className="h-3 w-3 shrink-0 text-slate-500" />
                <span
                  role="timer"
                  aria-label={`Deal ends in ${dd} days ${hh} hours`}
                  className="text-[10px] font-semibold tabular-nums text-slate-500"
                >
                  {dd}:{hh}:{mm}:{ss}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Clearance deals */}
      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-1.5 text-[17px] font-extrabold uppercase tracking-wide text-[#DC2626]">
            <Flame className="h-4 w-4 fill-[#DC2626] text-[#DC2626]" />
            Clearance Deals
          </h2>
          <Link
            href="/marketplace/deals"
            className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-slate-500 transition-colors hover:text-[#FF6B00]"
          >
            Limited stock
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {clearance.map((p) => (
            <ClearanceCard key={p.id} p={p} />
          ))}
        </div>
      </div>
    </section>
  )
}
