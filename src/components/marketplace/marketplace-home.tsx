"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowLeftRight, ArrowRight, Check, ChevronLeft, ChevronRight, Eye, Flame,
  Heart, Package, ShoppingCart, ShieldCheck,
  X, Zap,
  BadgeCheck, Truck,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { fetchWithTimeout } from "@/lib/fetch-timeout"
import { addToCart as addLine } from "@/lib/marketplace-cart"
import { openCartPopup, openQuickView } from "@/lib/marketplace-events"
import {
  MARKETPLACE_BRAND, MARKETPLACE_HERO, supplierDisplayName, type DemoProduct,
} from "@/lib/marketplace"
import { EMPTY_BANNERS, campaignView, flashSecondsLeft, linkOf, markPopupShown, parseBanners, pickPopupCampaign, slidesOfObjects, slotSliderProps, splitCountdown, stampPopup, type MarketBanners } from "@/lib/marketplace-banners"
import { rotationBucket, takeTimeRotated } from "@/lib/marketplace-rotation"
import { useMarketplaceTree } from "./market-category-store"
import { marketImage, cleanSupplierText } from "@/lib/marketplace-images"
import { cleanProductTitle, shortProductDescription } from "@/lib/marketplace-copy"
import { readCompare, toggleCompareStored } from "@/lib/marketplace-compare"
import { MarketplaceFooter } from "./marketplace-header"
import { BannerSlider } from "./banner-slider"
import { WelcomePopupCard } from "./welcome-popup"
import { ShopCollections, type CollectionItem } from "./shop-collections"
import { SeasonalSalesSection } from "./seasonal-sales-section"
import { CategoryShoppingSection, CategoryProductCard } from "./marketplace-category-sections"
import { BrandRail } from "./brand-rail"
import { MarketPrice } from "./market-price"
import { SaleCountdown, useSaleEnd } from "./sale-countdown"
import { isNewPick, isBestsellerPick, showSaleBadge, salePctOf } from "@/lib/marketplace-merch"
import { useMarketMerch, useSaleBadge, useProductDiscount } from "./market-flags"
import { FeaturePanels } from "./feature-panels"
import { FlashSalesBand, OccasionTilesRail, DealBands, PromoCarousel } from "./home-deal-sections"
import { MobileCategoryDiscovery } from "./mobile-category-discovery"
import { MobileHeroCarousel } from "./mobile-hero-carousel"
import { ErrorBoundary } from "./error-boundary"

type ScopeRow = {
  category_slug: string | null;
  subcategory_slug: string | null;
  leaf_slug: string | null;
  product_image_url: string | null;
}

interface DbProduct {
  id: string
  product_name: string
  product_description: string | null
  product_image_url: string | null
  original_price: number | null
  sale_price: number | null
  program_key: string | null
  is_featured: boolean
  stock?: number | null
  clicks?: number | null
  category_slug?: string | null
  subcategory_slug?: string | null
  created_at?: string | null
}

// Calm-at-rest storefront card: the whole card (image + name + price)
// opens the product page via a stretched link; hover rail (wishlist /
// quick view / compare) sits above it, plus Add to Bag. No review stars
// on the card.
function ProductCard({ p, onAdd, wished, onWish, added, href }: { p: DemoProduct; onAdd: () => void; wished: boolean; onWish: () => void; added: boolean; href?: string }) {
  const saleEnd = useSaleEnd(p.id)
  const { pct: discount, oldPrice } = useProductDiscount(p, p.id)
  const showSale = discount > 0
  const [compared, setCompared] = useState(() => !!readCompare()[p.id])
  const toggleCompare = () => setCompared(toggleCompareStored(p.id))
  const iconBtn =
    "flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-slate-600 shadow-[0_4px_16px_rgba(15,23,42,0.15)] backdrop-blur-sm transition-all hover:scale-105 hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#F59E0B] active:scale-95"
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_16px_40px_-16px_rgba(15,23,42,0.25)] focus-within:ring-2 focus-within:ring-[#F59E0B]">
      <div className="relative aspect-square w-full overflow-hidden bg-[#F8FAFC]">
        {p.image ? (
          <img src={marketImage(p.image)} alt={p.name} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none" }} />
        ) : (
          <span className="flex h-full w-full items-center justify-center" aria-hidden>
            <Package className="h-12 w-12 text-slate-200" />
          </span>
        )}
        {showSale && (
          <span className="absolute left-3 top-3 z-10 rounded-full bg-[#DC2626] px-2.5 py-1 text-[11px] font-bold tracking-wide text-white shadow-sm">-{discount}%</span>
        )}
        {/* top-right icon stack — wishlist / quick view / compare (desktop hover only; hidden on mobile & tablet) */}
        <div className="absolute right-3 top-3 z-10 flex flex-col gap-2.5 opacity-0 translate-y-1 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100 md:block">
          <button
            type="button"
            onClick={onWish}
            aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}
            aria-pressed={wished}
            title="Wishlist"
            className={`${iconBtn} ${wished ? "!bg-[#EF4444] !text-white" : "hover:!text-[#EF4444]"}`}
          >
            <Heart className={`h-[18px] w-[18px] ${wished ? "fill-current" : ""}`} />
          </button>
          {href ? (
            <button
              type="button"
              onClick={() => openQuickView(p.id)}
              aria-label={`Quick view ${p.name}`}
              title="Quick view"
              className={iconBtn}
            >
              <Eye className="h-[18px] w-[18px]" />
            </button>
          ) : (
            <span className={`${iconBtn} opacity-50`} aria-hidden>
              <Eye className="h-[18px] w-[18px]" />
            </span>
          )}
          <button
            type="button"
            onClick={toggleCompare}
            aria-label={compared ? "Remove from compare" : "Add to compare"}
            aria-pressed={compared}
            title="Compare"
            className={`${iconBtn} ${compared ? "!bg-[#0F172A] !text-white" : ""}`}
          >
            <ArrowLeftRight className="h-[18px] w-[18px]" />
          </button>
        </div>
        {href && (
        <div className="absolute inset-x-3 bottom-3 z-10 hidden translate-y-[130%] transition-transform duration-300 ease-out group-hover:translate-y-0 group-focus-within:translate-y-0 md:block">
          <button
            type="button"
            onClick={onAdd}
            className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold shadow-[0_8px_24px_rgba(15,23,42,0.3)] backdrop-blur-sm transition-colors active:scale-[0.99] ${added ? "bg-[#0B0F19]/95 text-white" : "bg-white/95 text-[#0F172A] hover:bg-[#F59E0B]"}`}
          >
            {added ? <><Check className="h-4 w-4" strokeWidth={3} /> Added to bag</> : <><ShoppingCart className="h-4 w-4" /> Add to Bag</>}
          </button>
        </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h5 className="line-clamp-2 text-[13px] font-medium leading-tight text-[#0F172A] transition-colors group-hover:text-[#B45309]">{cleanProductTitle(p.name)}</h5>
        <div className="flex items-baseline gap-1.5">
          <MarketPrice usd={p.price} className={`text-[15px] font-semibold tabular-nums ${showSale ? "text-[#DC2626]" : "text-[#0F172A]"}`} />
          {oldPrice && showSale && <MarketPrice usd={oldPrice} className="text-[11px] tabular-nums text-slate-400 line-through" />}
        </div>
        {showSale && saleEnd.trim() && (
          <SaleCountdown endAt={saleEnd} prefix="Sale ends in" className="mt-0.5 w-fit" />
        )}
      </div>
      <div className="relative z-10 px-3 pb-3 md:hidden">
        <button
          type="button"
          onClick={onAdd}
          className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13px] font-semibold transition-colors active:scale-[0.99] ${added ? "bg-[#0B0F19] text-white" : "bg-[#F6F7F9] text-[#0F172A] active:bg-[#F59E0B]"}`}
        >
          {added ? <><Check className="h-4 w-4" strokeWidth={3} /> Added</> : <><ShoppingCart className="h-4 w-4" /> Add</>}
        </button>
      </div>
      {/* stretched link — the whole card (image + name + price) opens the product page */}
      {href ? (
        <Link
          href={href}
          aria-label={p.name}
          className="absolute inset-0 z-0 rounded-2xl focus:outline-none"
        />
      ) : null}
    </div>
  )
}

// Side-promo frame: a real link to the section page while no slide carries
// its own destination; a plain box once slides link individually (avoids
// nested anchors — the slider renders its own link per slide).
function PromoBox({
  href,
  linked,
  label,
  className,
  style,
  children,
}: {
  href: string
  linked: boolean
  label: string
  className: string
  style?: React.CSSProperties
  children: React.ReactNode
}) {
  if (linked) {
    return (
      <div aria-label={label} className={className} style={style}>
        {children}
      </div>
    )
  }
  return (
    <Link href={href} aria-label={label} className={`group ${className}`} style={style}>
      {children}
    </Link>
  )
}

// Subtle section divider for a clean, modern storefront layout.
function SectionDivider() {
  return (
    <div className="my-8 sm:my-10 lg:my-12">
      <div className="relative h-[1px] w-full bg-[#E2E8F0]">
        <div className="absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 h-1 w-[160px] sm:w-[200px] bg-gradient-to-r from-[#0F172A]/60 via-[#F59E0B] to-[#0F172A]/60" />
      </div>
    </div>
  )
}

// Fire-and-forget popup analytics (view / click / close per campaign).
function logPopup(campaignId: string, event: "view" | "click" | "close") {
  try {
    fetch("/api/marketplace/popup-stats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campaign_id: campaignId, event }),
      keepalive: true,
    }).catch(() => {})
  } catch {
    // analytics must never break shopping
  }
}

// Live flash-sale countdown. Counts down to the admin's end datetime
// (Admin → Marketplace → Banners → Flash sale); with no end date set it
// runs a rolling 2-day window so the section never sits at 00.
const ROLLING_FLASH_SEC = 2 * 86400 + 9 * 3600 + 51 * 60
function useCountdown(endAt?: string) {
  const trimmed = (endAt || "").trim()
  const valid = trimmed.length > 0 && Number.isFinite(Date.parse(trimmed))
  const [left, setLeft] = useState(() => (valid ? flashSecondsLeft(trimmed) : ROLLING_FLASH_SEC))
  useEffect(() => {
    setLeft(valid ? flashSecondsLeft(trimmed) : ROLLING_FLASH_SEC)
    const t = setInterval(() => {
      if (valid) {
        // Re-resolve against the wall clock so background-throttled
        // tabs snap back to the true remaining time; holds 00 once the
        // sale ends (admin sets a new date to re-arm).
        setLeft(flashSecondsLeft(trimmed))
      } else {
        setLeft((v) => (v > 1 ? v - 1 : ROLLING_FLASH_SEC))
      }
    }, 1000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmed, valid])
  return splitCountdown(left)
}

const WISH_KEY = "tp_market_wish_v1"
const RECENT_KEY = "tp_market_recent_v1"

function readWish(): Record<string, boolean> {
  if (typeof window === "undefined") return {}
  try {
    const raw = window.localStorage.getItem(WISH_KEY)
    const arr = raw ? (JSON.parse(raw) as string[]) : []
    return Object.fromEntries((Array.isArray(arr) ? arr : []).map((id) => [id, true]))
  } catch {
    return {}
  }
}

function readRecentIds(): string[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(RECENT_KEY)
    const arr = raw ? (JSON.parse(raw) as string[]) : []
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : []
  } catch {
    return []
  }
}

function discountRateOf(p: { price: number; oldPrice?: number }): number {
  return p.oldPrice && p.oldPrice > p.price ? 1 - p.price / p.oldPrice : 0
}

// Take up to n items from pool, skipping (and recording) IDs already used
// by an earlier homepage section. Mutates `used`.
function takeFresh<T extends { id: string }>(pool: T[], used: Set<string>, n: number): T[] {
  const out: T[] = []
  for (const p of pool) {
    if (out.length >= n) break
    if (!used.has(p.id)) {
      out.push(p)
      used.add(p.id)
    }
  }
  return out
}

// Like takeFresh but starts at `offset` (wrapping around the pool) so the
// same products stop monopolising the homepage rails — the offset rotates
// over time via the `rot` state, giving different products their turn.
function takeRotated<T extends { id: string }>(
  pool: T[],
  used: Set<string>,
  n: number,
  offset: number,
): T[] {
  if (pool.length === 0) return []
  const start = ((offset % pool.length) + pool.length) % pool.length
  const out: T[] = []
  for (let i = 0; i < pool.length && out.length < n; i++) {
    const p = pool[(start + i) % pool.length]
    if (used.has(p.id)) continue
    out.push(p)
    used.add(p.id)
  }
  return out
}

interface RevStat { sum: number; n: number }

export function MarketplaceHome() {
  const [dbProducts, setDbProducts] = useState<DbProduct[]>([])
  // Strict-scoped per-department top-ups: the single catalog window below can
  // miss a department entirely (it holds 240 of 22k+ rows), leaving its
  // homepage section empty. These rows merge into the display pool.
  const [extraProducts, setExtraProducts] = useState<DbProduct[]>([])
  const [scopeRows, setScopeRows] = useState<ScopeRow[]>([])
  const [revStats, setRevStats] = useState<Record<string, RevStat>>({})
  const [tab, setTab] = useState<"new" | "featured" | "best">("new")
  const [wishlist, setWishlist] = useState<Record<string, boolean>>({})
  const [recentIds, setRecentIds] = useState<string[]>([])
  const [justAdded, setJustAdded] = useState<Record<string, boolean>>({})
  const trendRailRef = useRef<HTMLDivElement>(null)
  const storesRailRef = useRef<HTMLDivElement>(null)
  const promoRailRef = useRef<HTMLDivElement>(null)
  const trendPauseRef = useRef(false)
  const storesPauseRef = useRef(false)

  // Auto-moving rails disabled — pages no longer auto-scroll; shoppers scroll
  // manually through each section.
  const [query, setQuery] = useState("")
  const [banners, setBanners] = useState<MarketBanners>({ ...EMPTY_BANNERS, departments: {} })
  // Live, admin-editable department tree (Admin → Marketplace → Categories).
  const departments = useMarketplaceTree()
  // First-paint gate: while the live catalog hasn't arrived yet, render
  // neutral skeletons instead of fallback/empty designs — so visitors
  // never see a previous design flash before the current one paints.
  const [loaded, setLoaded] = useState(false)
  // Banner gate: banner-driven sections stay skeleton until the live
  // banner settings arrive, so a refresh never flashes stale defaults
  // before the current uploads paint.
  const [bannersReady, setBannersReady] = useState(false)
  // Per-visit welcome popup — shows on every visit (dismissal is
  // intentionally not persisted). Fully driven by Admin → Banners →
  // Welcome popup (on/off, text, image, link, delay + auto-close).
  const [showNotice, setShowNotice] = useState(false)
  // Campaigns already shown this visit — background data refreshes (30s
  // poll, window focus, realtime events) rebuild the campaign object and
  // must NEVER re-arm the popup timer. One popup per visit, period.
  const firedRef = useRef<Set<string>>(new Set())
  // Multi-campaign popup: due campaigns take turns (round-robin from the
  // admin order), each with its own schedule + frequency cap. Only ever
  // one popup per visit — never stacked.
  const campaign = useMemo(
    () => (bannersReady ? pickPopupCampaign(banners.popup_campaigns) : null),
    [banners, bannersReady]
  )
  const closeNotice = useCallback(() => {
    if (campaign) {
      stampPopup(campaign.frequency, campaign.id)
      logPopup(campaign.id, "close")
    }
    setShowNotice(false)
  }, [campaign])
  const trackPopupClick = useCallback(() => {
    if (campaign) logPopup(campaign.id, "click")
  }, [campaign])
  // Keyed on the campaign ID (a stable string), NOT the campaign object:
  // background data refreshes rebuild that object every 30s and must not
  // restart — or starve — the countdown.
  const campaignId = campaign?.id ?? null
  useEffect(() => {
    if (!campaign || !campaignId || firedRef.current.size > 0) return
    if (firedRef.current.has(campaignId)) return
    const c = campaign
    const t = setTimeout(
      () => {
        if (firedRef.current.has(c.id)) return
        firedRef.current.add(c.id)
        markPopupShown(c.id)
        stampPopup(c.frequency, c.id)
        logPopup(c.id, "view")
        setShowNotice(true)
      },
      Math.min(30, Math.max(0, c.delay_sec)) * 1000
    )
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId, bannersReady])
  useEffect(() => {
    if (!showNotice) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeNotice()
    }
    document.addEventListener("keydown", onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    let auto: ReturnType<typeof setTimeout> | null = null
    if (campaign && campaign.autoclose_sec > 0) {
      auto = setTimeout(() => closeNotice(), campaign.autoclose_sec * 1000)
    }
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = prev
      if (auto) clearTimeout(auto)
    }
  }, [showNotice, campaign, closeNotice])
  // Collection-cover rotation: every 10 minutes the tiles re-deal from each
  // node's own live photos, so covers change on their own over time.
  // Time-based bucket keeps all visitors in sync within each 10-minute window.
  const bucket = rotationBucket()
  const t = useCountdown(banners.flash_end_at)

  useEffect(() => {
    setWishlist(readWish())
    setRecentIds(readRecentIds())
    // Header search on other store pages lands here as /marketplace?q=...
    try {
      const q = new URLSearchParams(window.location.search).get("q")
      if (q) {
        setQuery(q)
        setTimeout(() => document.getElementById("trending")?.scrollIntoView({ behavior: "smooth", block: "start" }), 400)
      }
    } catch {
      // ignore malformed query strings
    }
  }, [])

  useEffect(() => {
    const supabase = createClient()
    let alive = true
    const load = () => {
      // Each query is time-boxed so a slow database renders skeletons fast
      // instead of hanging the whole homepage. The pool window ROTATES every
      // 10 minutes (bucket picks the sort) so repeat visitors don't see the
      // same 240 products over and over.
      const rot = Math.floor(Date.now() / 600000)
      const poolQ = supabase
          .from("affiliate_products")
          .select("id,product_name,product_description,product_image_url,original_price,sale_price,program_key,is_featured,stock,clicks,created_at,category_slug,subcategory_slug")
          .eq("is_active", true)
          .or("stock.is.null,stock.gt.0")
          .order("is_featured", { ascending: false })
      const orderedPoolQ =
        rot % 3 === 0
          ? poolQ.order("id", { ascending: true })
          : rot % 3 === 1
            ? poolQ.order("id", { ascending: false })
            : poolQ.order("created_at", { ascending: false })
      void fetchWithTimeout(
        orderedPoolQ.limit(120),
        8000
      ).then((result) => {
        try {
          if (!alive) return
          const data = result?.data
          if (data) setDbProducts(data as DbProduct[])
          setLoaded(true)
        } catch {}
      }).catch(() => {})
      void fetchWithTimeout(
        supabase
          .from("affiliate_products")
          .select("category_slug,subcategory_slug,leaf_slug,product_image_url")
          .eq("is_active", true)
          .or("stock.is.null,stock.gt.0")
          .neq("product_image_url", "")
          .order("is_featured", { ascending: false })
          .order("id", { ascending: true })
          .limit(800),
        8000
      ).then((result) => {
        try {
          const data = result?.data
          if (alive && data) setScopeRows(data as ScopeRow[])
        } catch {}
      }).catch(() => {})
      // Real review aggregates for honest ratings (public read policy).
      void fetchWithTimeout(
        supabase.from("marketplace_reviews").select("product_id,rating").limit(300),
        8000
      ).then((result) => {
        try {
          if (!alive || !result?.data) return
          const data = result.data as Array<{ product_id: string; rating: number }>
          const m: Record<string, RevStat> = {}
          for (const r of data) {
            const cur = m[r.product_id] || { sum: 0, n: 0 }
            cur.sum += Number(r.rating) || 0
            cur.n += 1
            m[r.product_id] = cur
          }
          setRevStats(m)
        } catch {}
      }).catch(() => {})
      // Admin-custom storefront banners (public site_settings read).
      void fetchWithTimeout(
        supabase.from("site_settings").select("value").eq("key", "marketplace_banners").maybeSingle(),
        8000
      ).then(
        (result) => {
          try {
            if (!alive) return
            const data = result?.data
            if (data) setBanners(parseBanners((data as { value?: unknown }).value))
            setBannersReady(true)
          } catch {
            setBannersReady(true)
          }
        },
        () => {
          if (alive) setBannersReady(true)
        }
      ).catch(() => {})
    }
    load()
    // Backstop: never leave banner sections skeletonised if the
    // settings request hangs — fall back to defaults after 8s.
    const readyBackstop = setTimeout(() => setBannersReady(true), 8000)
    const ch = supabase
      .channel(`market_home_${Date.now()}_${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "affiliate_products" }, (evt) => {
        // UPDATE fires on EVERY product click (the clicks counter) - reloading
        // the whole 4-query pool on it storms every open tab. React to
        // structure changes only; price/stock freshness rides the 30s poll
        // + window-focus refresh below.
        if ((evt as { eventType?: string }).eventType === "UPDATE") return
        load()
      })
      // Banner/slider saves in Admin go live instantly (no 30s wait).
      .on("postgres_changes", { event: "*", schema: "public", table: "site_settings", filter: "key=eq.marketplace_banners" }, () => load())
      .subscribe()
    const poll = setInterval(load, 30000)
    const onFocus = () => {
      load()
      setRecentIds(readRecentIds())
    }
    window.addEventListener("focus", onFocus)
    return () => {
      alive = false
      clearInterval(poll)
      clearTimeout(readyBackstop)
      window.removeEventListener("focus", onFocus)
      supabase.removeChannel(ch)
    }
  }, [])

  // Per-department top-up: guarantee every department that HAS products gets
  // a batch in the homepage pool (strict category_slug scoping — no leaks).
  // The main 240-row window below is only 1% of the catalog and can miss a
  // department entirely as data shifts.
  const toppedUpRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!loaded || departments.length === 0) return
    const counts = new Map<string, number>()
    for (const d of dbProducts) {
      if (d.category_slug && departments.some((dep) => dep.slug === d.category_slug)) {
        counts.set(d.category_slug, (counts.get(d.category_slug) || 0) + 1)
      }
    }
    const needy = departments.filter(
      (dep) => (counts.get(dep.slug) || 0) < 8 && !toppedUpRef.current.has(dep.slug)
    )
    if (needy.length === 0) return
    const supabase = createClient()
    for (const dep of needy) {
      toppedUpRef.current.add(dep.slug)
      void fetchWithTimeout(
        supabase
          .from("affiliate_products")
          .select("id,product_name,product_description,product_image_url,original_price,sale_price,program_key,is_featured,stock,clicks,created_at,category_slug,subcategory_slug")
          .eq("is_active", true)
          .or("stock.is.null,stock.gt.0")
          .eq("category_slug", dep.slug)
          .order("is_featured", { ascending: false })
          .order("id", { ascending: true })
          .limit(12),
        8000
      ).then((result) => {
        const rows = (result?.data ?? null) as DbProduct[] | null
        if (!rows || rows.length === 0) return
        setExtraProducts((prev) => {
          const seen = new Set(prev.map((p) => p.id))
          const add = rows.filter((r) => !seen.has(r.id))
          return add.length ? [...prev, ...add] : prev
        })
      }).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, departments, dbProducts])

  // Display pool = main window + per-department top-ups (deduped by id).
  const pool: DbProduct[] = useMemo(() => {
    if (extraProducts.length === 0) return dbProducts
    const seen = new Set(dbProducts.map((p) => p.id))
    return [...dbProducts, ...extraProducts.filter((p) => !seen.has(p.id))]
  }, [dbProducts, extraProducts])

  // Live catalog only — no demo products. Ratings/reviews come from real
  // marketplace_reviews rows; unrated products show as New.

  const { merch, saleBadges } = useMarketMerch()

  const liveProducts: DemoProduct[] = useMemo(
    () =>
      pool.map((d) => {
        const st = revStats[d.id]
        const salePct = salePctOf(merch, d.id)
        return {
          id: d.id,
          name: cleanSupplierText(d.product_name) || d.product_name,
          category: d.subcategory_slug ?? "",
          subcategory_slug: d.subcategory_slug ?? null,
          price: Number(d.sale_price ?? d.original_price ?? 0),
          oldPrice: d.original_price && Number(d.original_price) > Number(d.sale_price ?? d.original_price ?? 0)
            ? Number(d.original_price)
            : undefined,
          sale_pct: salePct > 0 ? salePct : undefined,
          rating: st && st.n > 0 ? st.sum / st.n : 0,
          reviews: st?.n ?? 0,
          image: d.product_image_url || "",
          badge: d.is_featured ? "Featured" : undefined,
          stockLeft: d.stock != null && Number(d.stock) > 0 ? Math.min(20, Math.max(1, Math.round(Number(d.stock)))) : undefined,
          shortDescription: shortProductDescription(d.product_description || d.product_name || ""),
        }
      }),
    [pool, revStats, merch]
  )

  const grid: DemoProduct[] = liveProducts

  // Deal sections draw DISJOINT product sets so a product never repeats
  // across the Flash band, Lightning and Clearance cards (and the ids are
  // reserved so the tab rails and Trending show different products too).
  const dealSplit = (() => {
    const deals = grid
      .filter((p) => discountRateOf(p) > 0 && showSaleBadge(saleBadges, merch, p.id))
      .sort(
        (a, b) =>
          discountRateOf(b) - discountRateOf(a) ||
          (Number(b.rating) || 0) - (Number(a.rating) || 0) ||
          (Number(b.reviews) || 0) - (Number(a.reviews) || 0)
      )
    const seen = new Set<string>()
    const take = (n: number) => {
      const out: DemoProduct[] = []
      for (const p of deals) {
        if (out.length >= n) break
        if (seen.has(p.id)) continue
        seen.add(p.id)
        out.push(p)
      }
      return out
    }
    const flash = take(10)
    const lightning = take(6)
    const clearance: DemoProduct[] = []
    for (const p of [...deals].reverse()) {
      if (clearance.length >= 6) break
      if (seen.has(p.id)) continue
      seen.add(p.id)
      clearance.push(p)
    }
    const tilePool = grid.filter((p) => !seen.has(p.id))
    return { flash, lightning, clearance, tilePool, seen }
  })()

  // Admin product picks (Promotional sections): when a section has hand-picked
  // products, show EXACTLY those real catalogue rows. Picks resolve against
  // the FULL catalogue (below), not just the homepage window - a picked
  // product must render even when it sits outside the display pool.
  const pickedIds = useMemo(() => {
    const ds = banners.deal_sections
    const ids = new Set<string>()
    for (const s of [ds?.flash, ds?.lightning, ds?.clearance]) {
      for (const id of s?.products || []) if (id) ids.add(id)
    }
    for (const sl of ds?.promoCarousel?.slides || []) for (const id of sl.products || []) if (id) ids.add(id)
    return [...ids]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(banners.deal_sections)])
  const poolIds = useMemo(() => new Set(pool.map((p) => p.id)), [pool])
  const pickedFetchedRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (pickedIds.length === 0) return
    const missing = pickedIds.filter((id) => !poolIds.has(id) && !pickedFetchedRef.current.has(id))
    if (missing.length === 0) return
    missing.forEach((id) => pickedFetchedRef.current.add(id))
    const supabase = createClient()
    void fetchWithTimeout(
      supabase
        .from("affiliate_products")
        .select("id,product_name,product_description,product_image_url,original_price,sale_price,program_key,is_featured,stock,clicks,created_at,category_slug,subcategory_slug")
        .in("id", missing)
        .limit(40),
      10000
    ).then((result) => {
      const rows = (result?.data ?? null) as DbProduct[] | null
      if (!rows || rows.length === 0) return
      setExtraProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id))
        const add = rows.filter((r) => !seen.has(r.id))
        return add.length ? [...prev, ...add] : prev
      })
    }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedIds, poolIds])
  const resolvePicks = (ids?: string[] | null): DemoProduct[] => {
    const out: DemoProduct[] = []
    for (const id of ids || []) {
      const p = liveProducts.find((x) => x.id === id)
      if (p) out.push(p)
    }
    return out
  }
  const flashPicked = resolvePicks(banners.deal_sections?.flash?.products)
  const lightningPicked = resolvePicks(banners.deal_sections?.lightning?.products)
  const clearancePicked = resolvePicks(banners.deal_sections?.clearance?.products)

  // Occasion-tile product picks (admin picker): resolve the picked products'
  // photos - from the page pool when possible, plus one top-up query for the
  // rest - so a picked product always fills its tile.
  const [tileImgs, setTileImgs] = useState<Record<string, string[]>>({})
  useEffect(() => {
    const tiles = banners.deal_sections?.occasion?.tiles
    if (!tiles) {
      setTileImgs({})
      return
    }
    const out: Record<string, string[]> = {}
    const needByTile: Record<string, string[]> = {}
    for (const [k, o] of Object.entries(tiles)) {
      const ids = ((o as { products?: string[] } | undefined)?.products || []).filter(Boolean)
      if (ids.length === 0) continue
      const imgs: string[] = []
      const need: string[] = []
      for (const id of ids) {
        const p = liveProducts.find((x) => x.id === id)
        if (p?.image) imgs.push(p.image)
        else need.push(id)
      }
      out[k] = imgs
      if (need.length > 0) needByTile[k] = need
    }
    setTileImgs(out)
    const allNeed = [...new Set(Object.values(needByTile).flat())].slice(0, 40)
    if (allNeed.length === 0) return
    const supabase = createClient()
    void (async () => {
      try {
        const { data } = await supabase
          .from("affiliate_products")
          .select("id,product_image_url")
          .in("id", allNeed)
        const map = new Map<string, string>()
        for (const r of (data || []) as Array<{ id: string; product_image_url: string | null }>) {
          if (r.product_image_url) map.set(String(r.id), r.product_image_url)
        }
        setTileImgs((prev) => {
          const next = { ...prev }
          for (const [k, need] of Object.entries(needByTile)) {
            next[k] = [...(prev[k] || []), ...need.map((id) => map.get(id)).filter((x): x is string => Boolean(x))]
          }
          return next
        })
      } catch {
        // pool photos already shown; ignore
      }
    })()
  }, [banners.deal_sections, liveProducts])

  const clicksById = new Map<string, number>(
    pool.map((d) => [d.id, Number(d.clicks) || 0])
  )
  const usedIds = new Set<string>(dealSplit.seen)
  const flashItems = takeTimeRotated(
    [...grid]
      .filter((p) => discountRateOf(p) > 0 && showSaleBadge(saleBadges, merch, p.id))
      .sort((a, b) => discountRateOf(b) - discountRateOf(a)),
    bucket,
    8,
    usedIds
  )
  const featured = takeTimeRotated(grid.filter((p) => p.badge === "Featured"), bucket, 8, usedIds)
  const createdById = useMemo(
    () => new Map(pool.map((d) => [d.id, d.created_at || ""])),
    [pool]
  )
  const newArrivals = takeTimeRotated(
    [...grid].sort(
      (a, b) =>
        Number(isNewPick(merch, b.id)) - Number(isNewPick(merch, a.id)) ||
        (createdById.get(b.id) || "").localeCompare(createdById.get(a.id) || "")
    ),
    bucket,
    8,
    usedIds
  )
  const bestPool = [...grid].sort(
    (a, b) =>
      Number(isBestsellerPick(merch, b.id)) - Number(isBestsellerPick(merch, a.id)) ||
      b.reviews - a.reviews ||
      (clicksById.get(b.id) || 0) - (clicksById.get(a.id) || 0) ||
      discountRateOf(b) - discountRateOf(a) ||
      b.rating - a.rating
  )
  const best = takeTimeRotated(bestPool, bucket, 8, usedIds)
  const trending = takeTimeRotated(
    [...grid]
      .filter((p) => !usedIds.has(p.id))
      .sort(
        (a, b) =>
          (clicksById.get(b.id) || 0) - (clicksById.get(a.id) || 0) ||
          discountRateOf(b) - discountRateOf(a)
      ),
    bucket,
    12,
    usedIds
  )
  const tabShown = tab === "new" ? newArrivals : tab === "featured" ? featured : best

  const q = query.trim().toLowerCase()
  const descById = useMemo(
    () => new Map(pool.map((d) => [d.id, `${d.product_name} ${d.product_description || ""}`.toLowerCase()])),
    [pool]
  )
  const matchQuery = (p: DemoProduct) =>
    !q ||
    p.name.toLowerCase().includes(q) ||
    p.category.toLowerCase().includes(q) ||
    (descById.get(p.id) || "").includes(q)
  const deptOf = useMemo(() => {
    const m = new Map<string, string>()
    pool.forEach((d) => {
      // Primary: category_slug should be the department slug.
      const dept = departments.find((dep) => dep.slug === d.category_slug)
      if (dept) {
        m.set(d.id, dept.slug)
        return
      }
      // Fallback: subcategory_slug matches a subcategory → use its parent dept.
      for (const dep of departments) {
        const sub = (dep.subs || []).find((s) => s.slug === d.subcategory_slug)
        if (sub) {
          m.set(d.id, dep.slug)
          return
        }
      }
    })
    return m
  }, [pool, departments])
  const shown = tabShown.filter((p) => matchQuery(p))
  const filtering = q.length > 0
  const tabEmpty = !filtering && tab !== "new" && tabShown.length === 0

  // Auto-rotate the promotional deals rail every 4 seconds.
  useEffect(() => {
    if (flashItems.length <= 6) return
    const el = promoRailRef.current
    if (!el) return
    const t = setInterval(() => {
      const max = el.scrollWidth - el.clientWidth
      if (max <= 0) return
      if (el.scrollLeft >= max) el.scrollTo({ left: 0, behavior: "smooth" })
      else el.scrollBy({ left: 560, behavior: "smooth" })
    }, 4000)
    return () => clearInterval(t)
  }, [flashItems.length])

  // Top stores: one tile per stocked subcategory (not per department),
  // so the rail has ~25 distinct tiles and scrolls well. Cover = that
  // subcategory's first live product photo — never a repeated generic.
  // Built from scopeRows (3000 rows with images) so more subcategories
  // get real product photos instead of department fallback images.
  const vendors = useMemo(() => {
    const bySub = new Map<string, DbProduct[]>()
    // Use scopeRows (has product_image_url for 3000 products) for broader
    // coverage than dbProducts (240 rows, full fields).
    pool.forEach((d) => {
      const key = d.subcategory_slug || d.category_slug
      if (!key) return
      const list = bySub.get(key) || []
      list.push(d)
      bySub.set(key, list)
    })
    // Also index scopeRows by subcategory for cover images that may fall
    // outside the first 240 products.
    const subCovers = new Map<string, string>()
    for (const r of scopeRows) {
      const key = r.subcategory_slug || r.category_slug
      if (key && r.product_image_url && !subCovers.has(key)) {
        subCovers.set(key, r.product_image_url)
      }
    }
    const out: Array<{ name: string; short: string; dept: string; slug: string; icon: string; cover: string }> = []
    departments.forEach((dep) => {
      (dep.subs || []).forEach((s) => {
        const items = bySub.get(s.slug) || []
        if (items.length === 0) return
        const cover = subCovers.get(s.slug) || items.find((d) => d.product_image_url)?.product_image_url || dep.image
        out.push({
          name: s.name,
          short: s.name,
          dept: dep.name,
          slug: s.slug,
          icon: dep.icon,
          cover,
        })
      })
    })
    return out
  }, [pool, scopeRows, departments])

  // Rotate which subcategory leads the Top Stores rail every 10 minutes
  // so all categories get visibility over time.
  const rotatedVendors = useMemo(() => {
    if (vendors.length <= 1) return vendors
    const k = bucket % vendors.length
    return [...vendors.slice(k), ...vendors.slice(0, k)]
  }, [vendors, bucket])

  // Auto-rotate Top Stores vendors rail every 4 seconds.
  useEffect(() => {
    if (vendors.length <= 6) return
    const el = storesRailRef.current
    if (!el) return
    const t = setInterval(() => {
      const max = el.scrollWidth - el.clientWidth
      if (max <= 0) return
      if (el.scrollLeft >= max) el.scrollTo({ left: 0, behavior: "smooth" })
      else el.scrollBy({ left: 480, behavior: "smooth" })
    }, 4000)
    return () => clearInterval(t)
  }, [vendors.length])

  // Auto-rotate trending rail every 4 seconds.
  useEffect(() => {
    if (trending.length <= 6) return
    const el = trendRailRef.current
    if (!el) return
    const t = setInterval(() => {
      const max = el.scrollWidth - el.clientWidth
      if (max <= 0) return
      if (el.scrollLeft >= max) el.scrollTo({ left: 0, behavior: "smooth" })
      else el.scrollBy({ left: 320, behavior: "smooth" })
    }, 4000)
    return () => clearInterval(t)
  }, [trending.length])

  // Real product photo per department for Shop-by-Department tiles
  // (CJ-style: actual catalog photos, not generic stock).
  const coverMaps = useMemo(() => {
    // Real product photos for every category slug (department AND
    // subcategory) - the mobile browse tiles and collections use these
    // instead of stock imagery. `multi` keeps up to 4 covers per slug so
    // the essentials grid can ROTATE its tile photos.
    const m = new Map<string, string>()
    const multi = new Map<string, string[]>()
    const set = (slug: string | null | undefined, img: string | null | undefined) => {
      if (!slug || !img) return
      if (!m.has(slug)) m.set(slug, img)
      const list = multi.get(slug) || []
      if (list.length < 4 && !list.includes(img)) {
        list.push(img)
        multi.set(slug, list)
      }
    }
    for (const r of scopeRows) {
      set(r.category_slug, r.product_image_url)
      set(r.subcategory_slug, r.product_image_url)
      set(r.leaf_slug, r.product_image_url)
    }
    // Top up any slug the scopeRows window missed (PostgREST caps every
    // query at 1000 rows) - fill gaps, never replace existing photos.
    pool.forEach((d) => {
      if (!d.product_image_url) return
      set(d.category_slug, d.product_image_url)
      set(d.subcategory_slug, d.product_image_url)
    })
    return { single: m, multi }
  }, [scopeRows, pool])
  const deptCover = coverMaps.single
  const deptCoverMulti = coverMaps.multi

  const heroImg = banners.hero_image || MARKETPLACE_HERO.image
  // Banner slides per slot: cover first, then extra admin uploads, each
  // with its own destination link. Every slot slides with its OWN
  // animation settings (Admin → Marketplace → Banners). Any save there
  // re-renders these instantly (realtime).
  const heroSlides = slidesOfObjects(banners.hero_image, banners.hero_slides, banners.links)
  const promoStripSlides = slidesOfObjects(banners.promo_image, banners.promo_slides, banners.links)
  const dealsSlides = slidesOfObjects(banners.promo_deals_image, banners.promo_deals_slides, banners.links)
  const newSlides = slidesOfObjects(banners.promo_new_image, banners.promo_new_slides, banners.links)
  const strip1Slides = slidesOfObjects(banners.strip1_image, banners.strip1_slides, banners.links)
  const strip2Slides = slidesOfObjects(banners.strip2_image, banners.strip2_slides, banners.links)
  const heroProps = slotSliderProps(banners, "hero_slides")
  // Hero defaults to "blocks" (Block Reveal) so the full artwork reveals cleanly
  // with no cropping. Admin can still override via slot_settings.hero_slides.
  if (!banners?.slot_settings?.hero_slides?.transition) {
    heroProps.transition = "blocks"
  }
  const promoStripProps = slotSliderProps(banners, "promo_slides")
  const dealsProps = slotSliderProps(banners, "promo_deals_slides")
  const newProps = slotSliderProps(banners, "promo_new_slides")
  const strip1Props = slotSliderProps(banners, "strip1_slides")
  const strip2Props = slotSliderProps(banners, "strip2_slides")

  const collections = useMemo<CollectionItem[]>(() => {
    const pools = new Map<string, string[]>()
    const used = new Set<string>()
    const push = (slug: string | null | undefined, img: string | null | undefined) => {
      if (!slug || !img) return
      const list = pools.get(slug) || []
      if (!list.includes(img)) {
        list.push(img)
        pools.set(slug, list)
      }
    }
    for (const r of scopeRows) {
      push(r.leaf_slug, r.product_image_url)
      push(r.subcategory_slug, r.product_image_url)
      push(r.category_slug, r.product_image_url)
    }

    const spin = (list: string[]): string[] => {
      if (list.length < 2 || bucket === 0) return list
      const k = bucket % list.length
      return [...list.slice(k), ...list.slice(0, k)]
    }
    const claim = (cands: string[]): string | null => {
      for (const c of spin(cands)) {
        if (!used.has(c)) {
          used.add(c)
          return c
        }
      }
      return null
    }
    // Rotate which departments show over time so a different set leads
    // the collections section periodically. Time-based bucket keeps all
    // visitors in sync within each 10-minute window.
    const deptRotOffset = bucket % Math.max(1, departments.length)
    return departments
      .slice(deptRotOffset).concat(departments.slice(0, deptRotOffset))
      .map((dep) => {
        // Real product photos first; the admin's own department banner is
        // the only fallback - never generic stock imagery.
        const stock = banners.departments[dep.slug] || ""
        const sideBanner = banners.sidebar_banners?.[dep.slug] || ""
        const pool = pools.get(dep.slug) || []
        const cover = claim(pool) || deptCover.get(dep.slug) || stock
        return {
          name: dep.name,
          slug: dep.slug,
          href: `/marketplace/category/${dep.slug}`,
          // Real rotating product photos for this department (never
          // undefined - CollectionTile filters this array on render).
          images: pool.filter(Boolean).slice(0, 12),
          image: cover,
          sideBanner,
          sideLink: sideBanner ? linkOf(banners, sideBanner) : "",
          subs: (dep.subs || []).map((s) => ({ name: s.name, slug: s.slug })),
        }
      })
  }, [scopeRows, departments, deptCover, bucket, banners])

  // Showcase sections: the 4 departments with the most live stock. Each
  // gets the showcase treatment with its stocked subcategories as pills.
  // Items are drawn from products not shown in any rail
  // above — distinct everywhere — topped up from the department shelf so
  // no section looks thin. Strict stored-category match only: a product
  // lives in exactly one department, so it can never appear under a
  // department it doesn't belong to.

  // Real recently-viewed products (recorded by product pages locally).
  const recentRows = useMemo(
    () =>
      recentIds
        .map((id) => pool.find((d) => d.id === id))
        .filter((d): d is DbProduct => !!d)
        .slice(0, 4),
    [recentIds, pool]
  )

  const addToCart = (p: DemoProduct) => {
    if (!/^[0-9a-f-]{36}$/i.test(p.id)) return
    addLine(p.id, 1)
    setJustAdded((m) => ({ ...m, [p.id]: true }))
    setTimeout(() => setJustAdded((m) => ({ ...m, [p.id]: false })), 1600)
    openCartPopup(p.id)
  }
  const addToCartLine = (id: string) => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return
    addLine(id, 1)
    openCartPopup(id)
  }
  const toggleWish = (id: string) =>
    setWishlist((m) => {
      const next = { ...m, [id]: !m[id] }
      if (!next[id]) delete next[id]
      try {
        window.localStorage.setItem(WISH_KEY, JSON.stringify(Object.keys(next)))
      } catch {
        // ignore
      }
      return next
    })
  const liveHref = (p: DemoProduct) =>
    /^[0-9a-f-]{36}$/i.test(p.id) ? `/marketplace/product/${p.id}` : undefined
  const cardProps = (p: DemoProduct) => ({
    p,
    onAdd: () => addToCart(p),
    wished: !!wishlist[p.id],
    onWish: () => toggleWish(p.id),
    added: !!justAdded[p.id],
    href: liveHref(p),
  })

  return (
    <ErrorBoundary fallback={<MarketplaceErrorFallback />}>
      <div className="w-full bg-[#F8FAFC] min-h-screen overflow-x-clip marketplace-body">

      <main className="mx-auto w-full max-w-[1480px] px-3 sm:px-6 lg:px-10 pt-2 pb-6 sm:pt-3 sm:pb-8 space-y-6 sm:space-y-8">

        {/* welcome popup — once per visit, fully driven by Admin →
            Banners → Welcome popup (layout, style, text, link, timing). */}
        {showNotice && campaign && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={campaign.title || "Special offer"}>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={closeNotice}
              className="absolute inset-0 bg-[#0F172A]/60 backdrop-blur-[2px]"
            />
            <WelcomePopupCard b={campaignView(campaign)} countdownEndAt={campaign.countdown_end_at} onClose={closeNotice} onCta={trackPopupClick} />
          </div>
        )}

        {/* Mobile hero carousel — mobile only. Separate mobile banner images
            from the desktop hero (Admin → Banners → Mobile Hero Banners).
            Falls back to desktop hero image when no mobile upload exists.
            Hidden on desktop/tablet. */}
        {/* Mobile promo strip - the admin's mobile promo copy (Promo & store
            info section) with the promo-bar colours. Desktop shows the full
            utility bar in the header instead. */}
        {banners.promo_enabled !== false && (banners.promo_message_mobile || "").trim() && (
          <div
            className="md:hidden w-full rounded-xl px-3 py-2 text-white text-[12px] font-semibold shadow-sm"
            style={{ backgroundImage: `linear-gradient(90deg, ${banners.promo_bar_from || "#1668DC"}, ${banners.promo_bar_to || "#0F4FB3"})` }}
          >
            <div className="flex items-center gap-2">
              {(banners.promo_badge_text || "").trim() && (
                <span
                  className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                  style={{ backgroundColor: banners.promo_badge_bg || "#FF3B30" }}
                >
                  {banners.promo_badge_text}
                </span>
              )}
              <p className="truncate">{banners.promo_message_mobile}</p>
            </div>
          </div>
        )}
        <ErrorBoundary fallback={<div className="md:hidden" />}>
          <MobileHeroCarousel className="md:hidden" fallbackImage={banners.hero_image || heroImg} />
        </ErrorBoundary>

        {/* Desktop hero — unchanged layout, hidden on phones */}
        <section className="w-full mb-0 sm:mb-4 hidden md:block !mt-0">
        <div className="grid w-full grid-cols-1 lg:grid-cols-3 gap-3 lg:gap-4 items-stretch">
        {!loaded || !bannersReady ? (
          <div className="lg:col-span-2 overflow-hidden rounded-lg bg-white shadow-sm aspect-[5/2] lg:aspect-auto lg:h-[380px] xl:h-[440px] animate-pulse" aria-hidden>
            <div className="h-full w-full bg-slate-100" />
          </div>
        ) : heroSlides.length > 0 ? (
          <div className="lg:col-span-2 overflow-hidden rounded-lg bg-white shadow-sm aspect-[5/2] lg:aspect-auto lg:h-[380px] xl:h-[440px]">
            <div className="relative block h-full w-full">
              <BannerSlider
                slides={heroSlides}
                alt="TechPivo Market — shop the collection"
                {...heroProps}
                objectFit="contain"
              />
            </div>
          </div>
        ) : (
          <div className="lg:col-span-2 rounded-lg relative overflow-hidden text-white min-h-[280px] lg:min-h-0 lg:h-[380px] xl:h-[440px] flex items-center" style={{ background: MARKETPLACE_BRAND.navy }}>
            <div className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-[#F59E0B]/10 blur-3xl pointer-events-none" />
            <div className="relative z-10 flex w-full flex-wrap items-center gap-x-5 gap-y-2 px-5 md:px-8 py-4">
              <div className="hidden sm:block h-40 w-40 shrink-0 overflow-hidden rounded-xl bg-white/5">
                <img src={heroImg} alt="" loading="eager" decoding="async" fetchPriority="high" className="h-full w-full object-cover" />
              </div>
              <div className="min-w-0 flex-1">
                {banners.promo_enabled !== false && (
                  <span className="text-[#EF4444] text-[11px] font-bold tracking-wide uppercase">{MARKETPLACE_HERO.kicker}</span>
                )}
                <h1 className="text-white text-xl md:text-2xl font-extrabold tracking-tight leading-tight">
                  {MARKETPLACE_HERO.titleA} <span className="text-[#F59E0B]">{MARKETPLACE_HERO.titleB}</span>
                </h1>
              </div>
              <span className="text-white text-xl font-extrabold whitespace-nowrap">{MARKETPLACE_HERO.price}</span>
              <Link href="#trending" className="bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A] text-[13px] font-bold px-4 py-2.5 rounded-lg transition-colors inline-flex items-center gap-1.5 shrink-0">
                Shop the Drop <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        )}

          {/* hero side promos — desktop only, stacked full-height on right */}
          <div className="grid grid-cols-2 gap-3 lg:flex lg:flex-col lg:gap-4 lg:h-[380px] xl:h-[440px]">
            {!bannersReady ? (
              <>
                <div className="aspect-[23/10] lg:aspect-auto lg:flex-1 overflow-hidden rounded-lg bg-white shadow-sm animate-pulse" aria-hidden>
                  <div className="h-full w-full bg-slate-100" />
                </div>
                <div className="aspect-[23/10] lg:aspect-auto lg:flex-1 overflow-hidden rounded-lg bg-white shadow-sm animate-pulse" aria-hidden>
                  <div className="h-full w-full bg-slate-100" />
                </div>
              </>
            ) : (
              <>
                <PromoBox
                  href="/marketplace/deals"
                  linked={dealsSlides.some((s) => !!s.link)}
                  label="Mega Deal — up to 50% off"
                  className={`relative overflow-hidden rounded-lg text-white shadow-sm transition-shadow hover:shadow-md aspect-[23/10] lg:aspect-auto lg:flex-1 lg:min-h-0 ${dealsSlides.length > 0 ? "block bg-[#F1F5F9]" : "p-4 flex items-center gap-3"}`}
                  style={dealsSlides.length > 0 ? undefined : { background: "linear-gradient(150deg, #DC2626 0%, #991B1B 100%)" }}
                >
                  {dealsSlides.length > 0 ? (
                    <BannerSlider slides={dealsSlides} alt="Mega Deal — up to 50% off" objectFit="contain" {...dealsProps} />
                  ) : (
                    <>
                      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20">
                        <Flame className="h-5 w-5" />
                      </span>
                      <span className="relative min-w-0 flex-1">
                        <span className="block text-[15px] font-extrabold leading-tight">Mega Deal — Up to 50% Off</span>
                        <span className="block text-xs text-white/80">Today only — biggest price drops</span>
                      </span>
                      <ArrowRight className="relative h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </>
                  )}
                </PromoBox>
                <PromoBox
                  href="/marketplace/new-arrivals"
                  linked={newSlides.some((s) => !!s.link)}
                  label="New Season Tech Drop"
                  className={`relative overflow-hidden rounded-lg text-white shadow-sm transition-shadow hover:shadow-md aspect-[23/10] lg:aspect-auto lg:flex-1 lg:min-h-0 ${newSlides.length > 0 ? "block bg-[#F1F5F9]" : "p-4 flex items-center gap-3"}`}
                  style={newSlides.length > 0 ? undefined : { background: "linear-gradient(150deg, #F59E0B 0%, #F97316 100%)" }}
                >
                  {newSlides.length > 0 ? (
                    <BannerSlider slides={newSlides} alt="New Season Tech Drop" objectFit="contain" {...newProps} />
                  ) : (
                    <>
                      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/20">
                        <Zap className="h-5 w-5" />
                      </span>
                      <span className="relative min-w-0 flex-1">
                        <span className="block text-[15px] font-extrabold leading-tight">New Season Tech Drop</span>
                        <span className="block text-xs text-white/85">Fresh stock, first to own</span>
                      </span>
                      <ArrowRight className="relative h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </>
                  )}
                </PromoBox>
              </>
            )}
          </div>
        </div>
        </section>

        {/* Promotional category banner carousel (Image 2) — rich, swipeable
            slides managed in Admin → Marketplace → Promotional sections. */}
        {banners.deal_sections?.promoCarousel?.enabled !== false && (
          <ErrorBoundary fallback={<div />}>
            <PromoCarousel
              slides={banners.deal_sections?.promoCarousel?.slides || []}
              products={liveProducts}
              title={banners.deal_sections?.promoCarousel?.title || "Shop by category"}
              link={banners.deal_sections?.promoCarousel?.link || "/marketplace/shop"}
              autoplay={banners.deal_sections?.promoCarousel?.autoplay !== false}
              intervalSec={banners.deal_sections?.promoCarousel?.intervalSec || 6}
            />
          </ErrorBoundary>
        )}

        {/* Mobile category discovery — mobile only. 16 items in a 4-col grid.
            Replaces the desktop Shop by Collection on phones. Category images
            rotate through real products from each department. */}
        <MobileCategoryDiscovery className="md:hidden" covers={deptCoverMulti} />

        {/* Flash Sales band - crimson takeover with live deal cards */}
        {banners.deal_sections?.flash?.enabled !== false && (
          <ErrorBoundary fallback={<div />}>
            <FlashSalesBand
              products={flashPicked.length > 0 ? flashPicked : dealSplit.flash}
              href={banners.deal_sections?.flash?.link || "/marketplace/deals"}
              title={banners.deal_sections?.flash?.title || "Flash Sales"}
              seeAllText={banners.deal_sections?.flash?.seeAllText || "See All"}
              endAt={banners.deal_sections?.flash?.endAt || undefined}
              maxProducts={banners.deal_sections?.flash?.maxProducts || 10}
              onAdd={addToCartLine}
            />
          </ErrorBoundary>
        )}

        {/* Shop by occasion - holiday / gifting tiles carousel */}
        {banners.deal_sections?.occasion?.enabled !== false && (
          <ErrorBoundary fallback={<div />}>
            <OccasionTilesRail
              products={dealSplit.tilePool}
              links={banners.deal_sections?.occasion?.links}
              tiles={banners.deal_sections?.occasion?.tiles}
              picked={tileImgs}
            />
          </ErrorBoundary>
        )}

        {/* Lightning Deals + Clearance Deals twin panels */}
        <ErrorBoundary fallback={<div />}>
          <DealBands
            products={grid}
            lightning={banners.deal_sections?.lightning}
            clearance={banners.deal_sections?.clearance}
            lightningItems={lightningPicked.length > 0 ? lightningPicked : dealSplit.lightning}
            clearanceItems={clearancePicked.length > 0 ? clearancePicked : dealSplit.clearance}
          />
        </ErrorBoundary>

        {/* Shop by collections — desktop only, hidden on phones */}
        {!loaded ? (
          <section aria-label="Loading collections" className="bg-white rounded-2xl p-5 shadow-sm animate-pulse hidden md:block" aria-hidden>
            <div className="mb-4 h-6 w-48 rounded bg-slate-100" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {Array.from({ length: 14 }).map((_, i) => (
                <div key={i}>
                  <div className="aspect-[5/4] w-full rounded-xl bg-slate-100" />
                  <div className="mx-auto mt-2 h-4 w-3/4 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          </section>
) : (
  <ErrorBoundary fallback={<section className="shop-collections hidden md:block bg-white rounded-2xl p-5 shadow-sm" aria-hidden><div className="text-center py-10"><p className="text-sm text-slate-500">Collections unavailable</p></div></section>}>
    <ShopCollections collections={collections} />
  </ErrorBoundary>
)}

{/* Seasonal Sales promotional section — banner left, product carousel right */}
        <ErrorBoundary fallback={<section className="bg-white rounded-2xl p-5 shadow-sm" aria-hidden><div className="text-center py-10"><p className="text-sm text-slate-500">Sales section unavailable</p></div></section>}>
          <SeasonalSalesSection />
        </ErrorBoundary>

        {/* flash deals — live discounted products under an editable countdown banner.
            Admin → Marketplace → Promotional sections → Christmas Flash Sale.
            Hidden while the toggle is off, before the start time, or after expiry. */}
        {/* flash deals — live discounted products under an editable countdown banner.
            Admin → Marketplace → Promotional sections → Christmas Flash Sale.
            Hidden while the toggle is off, before the start time, or after expiry. */}
        {(
          banners.flash_enabled !== false &&
          !banners.flash_hide &&
          flashItems.length > 0 &&
          (!banners.flash_start_at || Date.now() >= Date.parse(banners.flash_start_at))
        ) && (
          <section id="flash-deals" className="overflow-hidden rounded-2xl bg-white shadow-sm scroll-mt-4">
            {banners.flash_banner_image?.trim() ? (
              <Link href={banners.specials_link || "/marketplace#flash-deals"} aria-label={banners.flash_title || "Flash Sale"}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={banners.flash_banner_image.trim()} alt={banners.flash_title || "Flash Sale"} loading="lazy" decoding="async" className="block h-auto w-full" />
              </Link>
            ) : (
              <div
                className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between md:px-6"
                style={{ background: `linear-gradient(100deg, ${banners.flash_bg_from || "#DC2626"} 0%, ${banners.flash_bg_to || "#991B1B"} 100%)` }}
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded bg-white px-2.5 py-1 text-[11px] font-bold uppercase text-[#991B1B]">
                    <Flame className="h-3.5 w-3.5" /> {banners.flash_badge || "Flash Sale"}
                  </span>
                  <div
                    className={banners.flash_text_bg?.trim() ? "rounded-xl px-3 py-1.5" : undefined}
                    style={banners.flash_text_bg?.trim() ? { background: banners.flash_text_bg.trim() } : undefined}
                  >
                    <h3 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">{banners.flash_title || "Christmas Flash Sale - Up to 50% Off"}</h3>
                    <p className="text-xs text-white/80">{banners.flash_subtitle || "Hurry — discounted stock goes fast"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5" aria-label="Offer countdown">
                  {[
                    { v: t.days, l: "Days" },
                    { v: t.hrs, l: "Hrs" },
                    { v: t.mins, l: "Min" },
                    { v: t.secs, l: "Sec" },
                  ].map((x, i, arr) => (
                    <span key={x.l} className="flex items-center gap-1.5">
                      <span className="min-w-12 rounded-lg bg-white/15 px-2 py-1.5 text-center backdrop-blur-sm">
                        <span className="block text-lg font-extrabold tabular-nums text-white">{x.v}</span>
                        <span className="block text-[9px] font-bold uppercase text-white/75">{x.l}</span>
                      </span>
                      {i < arr.length - 1 && <span className="font-bold text-white/60">:</span>}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 p-4 sm:p-5 lg:grid-cols-4">
              {flashItems.map((p) => (
                <ProductCard key={p.id} {...cardProps(p)} />
              ))}
            </div>
          </section>
        )}

        {/* tabbed products — live catalog */}
        <section id="trending" className="bg-white rounded-2xl p-5 shadow-sm scroll-mt-4">
          <style>{`.tab-rail{scrollbar-width:none;-ms-overflow-style:none}.tab-rail::-webkit-scrollbar{display:none}`}</style>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
            {/* Tab pills — generous padding so labels never touch, and a
                swipeable snap row on narrow screens (finger-scrollable). */}
            <div className="mp-rail relative flex items-center gap-1.5 bg-[#F8FAFC] border border-[#E2E8F0] p-1.5 rounded-xl overflow-x-auto snap-x overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden tab-rail">
              {([
                { id: "new", label: "New Arrivals" },
                { id: "featured", label: "Featured Products" },
                { id: "best", label: "Best Selling" },
              ] as const).map((b) => (
                <button
                  key={b.id}
                  onClick={() => setTab(b.id)}
                  aria-pressed={tab === b.id}
                  className={`shrink-0 snap-start whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${tab === b.id ? "text-white bg-[#DC2626] shadow-sm" : "text-slate-600 hover:text-[#0F172A] hover:bg-white"}`}
                >
                  {b.label}
                </button>
              ))}
            </div>
            <span className="text-sm text-slate-500 hidden sm:block">
              Shop the collection
            </span>
          </div>
          {filtering && (
            <div className="flex flex-wrap items-center gap-2 pb-3">
              {q && (
                <button
                  onClick={() => setQuery("")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold bg-slate-100 text-slate-700 rounded-full px-3 py-1.5 hover:bg-slate-200"
                >
                  “{query.trim()}” <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          {!loaded ? (
            <div className="flex gap-3 overflow-x-auto pb-1 snap-x pt-1 animate-pulse md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-3 lg:gap-3 md:overflow-hidden md:pb-0" aria-hidden aria-label="Loading products">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="shrink-0 snap-start w-44 sm:w-52 md:w-full rounded-xl border border-[#E2E8F0] bg-white p-3">
                  <div className="aspect-square w-full rounded-lg bg-slate-100" />
                  <div className="mt-3 h-4 w-full rounded bg-slate-100" />
                  <div className="mt-2 h-4 w-2/3 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : shown.length > 0 ? (
            <div className="flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory pt-1 md:grid md:grid-cols-4 md:overflow-hidden md:pb-0 md:pt-0 lg:gap-4">
              {shown.map((p) => (
                <div key={p.id} className="shrink-0 snap-start w-44 sm:w-52 md:w-full">
                  <ProductCard key={p.id} {...cardProps(p)} />
                </div>
              ))}
            </div>
          ) : liveProducts.length === 0 ? (
            <div className="text-center py-10">
              <Package className="h-10 w-10 text-slate-300 mx-auto mb-3" />
              <p className="font-bold text-[#0F172A]">Fresh stock is on the way</p>
              <p className="text-sm text-slate-500 mt-1">New picks land here as soon as they sync — browse the departments meanwhile.</p>
              <Link
                href={`/marketplace/category/${departments[0]?.slug ?? ""}`}
                className="inline-block mt-4 bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A] text-sm font-bold px-5 py-2.5 rounded-lg transition-colors"
              >
                Browse departments
              </Link>
            </div>
          ) : tabEmpty ? (
            <div className="text-center py-10">
              <Package className="h-10 w-10 text-slate-300 mx-auto mb-3" />
              <p className="font-bold text-[#0F172A]">
                {tab === "featured" ? "No featured products yet" : "No best sellers yet"}
              </p>
              <p className="text-sm text-slate-500 mt-1">
                {tab === "featured"
                  ? "Hand-picked highlights land here — browse the latest arrivals meanwhile."
                  : "Top-rated picks appear here as soon as customers start reviewing."}
              </p>
              <button
                onClick={() => setTab("new")}
                className="mt-4 bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A] text-sm font-bold px-5 py-2.5 rounded-lg transition-colors"
              >
                Shop new arrivals
              </button>
            </div>
          ) : (
            <div className="text-center py-10">
              <p className="font-bold text-[#0F172A]">No products match your search</p>
              <p className="text-sm text-slate-500 mt-1">Try a different search.</p>
              <button
                onClick={() => setQuery("")}
                className="mt-3 bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A] text-sm font-bold px-5 py-2.5 rounded-lg transition-colors"
              >
                Clear filters
              </button>
            </div>
          )}
        </section>

        {/* feature panels — removed to avoid a duplicate New/Best/Featured section
            right after Shop by Collections; the tabbed products rail above
            already covers New Arrivals / Featured Products / Best Selling. */}
        {null}

        {/* trending slider — products not shown in any rail above */}
        {(() => {
          if (trending.length < 2) return null
          return (
          <section className="bg-white rounded-2xl p-5 shadow-sm">
            <style>{`.trend-rail{scrollbar-width:none;-ms-overflow-style:none}.trend-rail::-webkit-scrollbar{display:none}`}</style>
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="text-[#DC2626] text-[11px] font-bold uppercase tracking-wider block">Most viewed right now</span>
                <h2 className="text-lg font-bold text-[#0F172A]">Trending Now</h2>
              </div>
            </div>
            {/* relative wrapper contains the fade overlay: without it the
                absolute fade escaped to <body> (the nearest positioned
                ancestor) and stretched the full page height at the right
                edge - the light "cloud" line beside the dark footer. */}
            <div className="relative">
            <div
              id="trend-rail"
              className="mp-rail trend-rail flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory scroll-smooth  overscroll-x-contain"
              ref={trendRailRef}
            >
              {trending.map((p) => (
                <div key={p.id} className="w-44 sm:w-52 shrink-0 snap-start">
                  <ProductCard {...cardProps(p)} />
                </div>
              ))}
            </div>
            </div>
          </section>
          )
        })()
        }

        {/* category shopping sections — split into two groups with slim banners between */}
        {departments.slice(0, 7).map((dep) => {
          const sideBanner = banners.sidebar_banners?.[dep.slug] || ""
          return (
            <div key={dep.slug} className="category-shopping">
              <ErrorBoundary fallback={<div className="category-shopping border border-[#E2E8F0] rounded-2xl p-4 bg-white shadow-sm"><p className="text-sm text-slate-500 text-center py-4">Section unavailable</p></div>}>
                <CategoryShoppingSection
                  dept={dep}
                  products={liveProducts}
                  deptOf={deptOf}
                  onAdd={addToCart}
                  wished={wishlist}
                  onWish={toggleWish}
                  added={justAdded}
                  sideBanner={sideBanner}
                  sideLink={sideBanner ? linkOf(banners, sideBanner) : ""}
                />
              </ErrorBoundary>
            </div>
          )
        })}
{/* slim banner strip 1 — between category groups */}
{!bannersReady ? (
  <section aria-hidden className="aspect-[16/3] overflow-hidden rounded-2xl bg-white shadow-sm animate-pulse">
    <div className="h-full w-full bg-slate-100" />
  </section>
) : strip1Slides.length > 0 ? (
  <section aria-label="Featured promotion" className="relative aspect-[16/3] overflow-hidden rounded-2xl shadow-sm bg-[#F1F5F9]">
    <BannerSlider slides={strip1Slides} alt="Featured promotion" objectFit="contain" {...strip1Props} />
  </section>
) : (
  <section className="relative overflow-hidden rounded-2xl shadow-sm" style={{ background: "linear-gradient(100deg, #0F172A 0%, #1E3A8A 100%)" }}>
    <div className="flex h-[92px] sm:h-[120px] items-center gap-3 px-4 sm:gap-4 sm:px-6">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 sm:h-14 sm:w-14">
        <Truck className="h-5 w-5 text-[#F59E0B] sm:h-6 sm:w-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-extrabold tracking-tight text-white sm:text-xl">
          Tracked delivery on every order
        </span>
        <span className="hidden text-xs text-white/75 sm:block">
          Quality-checked products · Secure payment · 7–12 day delivery
        </span>
      </span>
      <Link
        href="/marketplace/best-sellers"
        className="shrink-0 rounded-lg bg-[#F59E0B] px-4 py-2.5 text-[13px] font-bold text-[#0F172A] transition-colors hover:bg-[#D97706] sm:px-6 sm:py-3 sm:text-sm"
      >
        Shop best sellers
      </Link>
    </div>
  </section>
)}
        {departments.slice(7).map((dep) => {
          const sideBanner = banners.sidebar_banners?.[dep.slug] || ""
          return (
            <div key={dep.slug} className="category-shopping">
              <ErrorBoundary fallback={<div className="category-shopping border border-[#E2E8F0] rounded-2xl p-4 bg-white shadow-sm"><p className="text-sm text-slate-500 text-center py-4">Section unavailable</p></div>}>
                <CategoryShoppingSection
                  dept={dep}
                  products={liveProducts}
                  deptOf={deptOf}
                  onAdd={addToCart}
                  wished={wishlist}
                  onWish={toggleWish}
                  added={justAdded}
                  sideBanner={sideBanner}
                  sideLink={sideBanner ? linkOf(banners, sideBanner) : ""}
                />
              </ErrorBoundary>
            </div>
          )
        })}
{/* slim banner strip 2 — after second category group */}
{!bannersReady ? (
  <section aria-hidden className="aspect-[16/3] overflow-hidden rounded-2xl bg-white shadow-sm animate-pulse">
    <div className="h-full w-full bg-slate-100" />
  </section>
) : strip2Slides.length > 0 ? (
  <section aria-label="Special offer" className="relative aspect-[16/3] overflow-hidden rounded-2xl shadow-sm bg-[#F1F5F9]">
    <BannerSlider slides={strip2Slides} alt="Special offer" objectFit="contain" {...strip2Props} />
      </section>
) : (
  <section className="relative overflow-hidden rounded-2xl shadow-sm" style={{ background: "linear-gradient(100deg, #F59E0B 0%, #EA580C 60%, #DC2626 100%)" }}>
    <div className="flex h-[92px] sm:h-[120px] items-center gap-3 px-4 sm:gap-4 sm:px-6">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/20 sm:h-14 sm:w-14">
        <Zap className="h-5 w-5 text-white sm:h-6 sm:w-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-extrabold tracking-tight text-white sm:text-xl">
          Fresh tech drops every week
        </span>
        <span className="hidden text-xs text-white/85 sm:block">
          New arrivals land weekly — be the first to own them
        </span>
      </span>
      <Link
        href="/marketplace/new-arrivals"
        className="shrink-0 rounded-lg bg-[#0F172A] px-4 py-2.5 text-[13px] font-bold text-white transition-colors hover:bg-black sm:px-6 sm:py-3 sm:text-sm"
      >
        See new arrivals
      </Link>
    </div>
  </section>
)}

        {/* top stores — same card style as collections, as a slider */}
        {vendors.length > 0 && (
          <section id="vendors" className="bg-white rounded-2xl p-5 shadow-sm scroll-mt-4">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <span className="text-[#DC2626] text-[11px] font-bold uppercase tracking-wider block">Top rated this week</span>
                <h2 className="text-lg font-bold text-[#0F172A]">Top Stores</h2>
              </div>
            </div>
            <div
              ref={storesRailRef}
              className="flex gap-3 overflow-x-auto pb-1 snap-x stores-rail"
              style={{ scrollbarWidth: "none" }}
            >
              <style>{`.stores-rail{scrollbar-width:none;-ms-overflow-style:none}.stores-rail::-webkit-scrollbar{display:none}`}</style>
              {rotatedVendors.map((v) => (
                <Link
                  key={v.slug}
                  href={`/marketplace/category/${v.slug}`}
                  title={v.name}
                  aria-label={`${v.name} store`}
                  className="group block w-40 shrink-0 snap-start sm:w-48"
                >
                  <span className="block aspect-[5/4] w-full overflow-hidden rounded-xl bg-[#F1F5F9] transition-colors group-hover:bg-[#E8EEF4]">
                  {v.cover ? (
                    <img
                      src={marketImage(v.cover)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      onError={(e) => {
                        const t = e.currentTarget
                        t.src = ""
                        t.style.display = "none"
                      }}
                    />
                  ) : null}
                  </span>
                  <span className="mt-2 block truncate text-center text-[13px] font-medium text-slate-700 transition-colors group-hover:text-[#B45309]">
                    {v.short}
                  </span>
                  <span className="block truncate text-center text-[11px] text-slate-400">
                    {v.dept}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* All Your Essentials — promotional banner (original position:
            between Top Stores and Brands). */}
        {!bannersReady ? (
        <section aria-hidden className="relative aspect-[8/3] overflow-hidden rounded-2xl bg-white shadow-sm animate-pulse">
          <div className="h-full w-full bg-slate-100" />
        </section>
        ) : banners.promo_enabled !== false && (
        promoStripSlides.length > 0 ? (
        <section className="relative aspect-[8/3] overflow-hidden rounded-2xl shadow-sm bg-[#F1F5F9]">
          <div className="relative block h-full w-full">
            <BannerSlider slides={promoStripSlides} alt="TechPivo Home Essentials promo" objectFit="contain" {...promoStripProps} />
          </div>
        </section>
        ) : (
        <section
          className="rounded-2xl overflow-hidden p-6 md:p-8 text-[#0F172A] relative"
          style={{ background: "linear-gradient(120deg, #F59E0B 0%, #F97316 55%, #EF4444 100%)" }}
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-3 flex items-center justify-center">
              <div className="w-32 h-32 rounded-full border-4 border-white flex flex-col items-center justify-center bg-black/15 text-white">
                <span className="text-3xl font-extrabold leading-none">50%</span>
                <span className="text-[11px] font-bold uppercase">OFF PROMO</span>
              </div>
            </div>
            <div className="md:col-span-6 text-center md:text-left space-y-1.5">
              <span className="bg-[#0F172A] text-white text-[11px] font-bold uppercase px-2 py-0.5 rounded">Major Appliance Drop</span>
              <h3 className="text-2xl font-bold tracking-tight text-white">TechPivo Home Essentials — Washer & Smart Devices</h3>
              <p className="text-white/85">Top-brand high-efficiency smart home devices at seasonal prices.</p>
            </div>
            <div className="md:col-span-3 flex items-center justify-center md:justify-end">
              <Link
                href="/marketplace/category/home-appliances"
                className="bg-[#0F172A] hover:bg-black text-white text-sm font-bold px-6 py-3 rounded-lg transition-colors shadow-lg"
              >
                Shop Appliances
              </Link>
            </div>
          </div>
          </section>
        ))}

        {/* brands — live catalog brands only, with loading skeleton */}
        {!loaded ? (
          <section aria-label="Loading brands" className="bg-white rounded-2xl p-5 shadow-sm animate-pulse" aria-hidden>
            <div className="mb-4 h-6 w-40 rounded bg-slate-100" />
            <div className="flex gap-3 overflow-hidden">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="h-[92px] w-36 shrink-0 rounded-xl bg-slate-100" />
              ))}
            </div>
          </section>
        ) : (
          <ErrorBoundary fallback={<section aria-label="Loading brands" className="bg-white rounded-2xl p-5 shadow-sm animate-pulse" aria-hidden><div className="mb-4 h-6 w-40 rounded bg-slate-100" /><div className="flex gap-3 overflow-hidden">{Array.from({ length: 7 }).map((_, i) => (<div key={i} className="h-[92px] w-36 shrink-0 rounded-xl bg-slate-100" />))}</div></section>}>
            <BrandRail products={pool} />
          </ErrorBoundary>
        )}

        {/* recently viewed — real local history */}
        {recentRows.length > 0 && (
          <section className="bg-white rounded-2xl p-5 shadow-sm">
            <h3 className="text-lg font-bold text-[#0F172A] mb-4">Recently Viewed Products</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {recentRows.map((d) => {
                const price = Number(d.sale_price ?? d.original_price ?? 0)
                return (
                  <Link key={d.id} href={`/marketplace/product/${d.id}`} className="flex items-center gap-3 p-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-slate-100 transition-colors">
                    <div className="w-16 h-16 rounded-lg bg-white p-1.5 shrink-0 flex items-center justify-center border border-[#E2E8F0]">
                      {d.product_image_url ? (
                        <img src={marketImage(d.product_image_url)} alt={d.product_name} loading="lazy" decoding="async" className="w-full h-full object-cover rounded" />
                      ) : (
                        <Package className="h-7 w-7 text-slate-200" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h5 className="text-sm font-semibold text-[#0F172A] line-clamp-1">{d.product_name}</h5>
                      <MarketPrice usd={price} className="text-sm font-bold text-[#EF4444]" />
                      <span className="block text-[10px] text-[#10B981] font-medium">Tracked delivery</span>
                    </div>
                  </Link>
                )
              })}
            </div>
          </section>
        )}

        {/* store promise */}
        <p className="text-center text-[11px] text-slate-400 px-4">
          Every order is quality-checked, securely paid and delivered with tracking — shop with confidence on TechPivo Market.
        </p>

        {/* bottom nav is provided by MarketplaceHeader (shared across all pages) */}
      </main>
      <MarketplaceFooter />
    </div>
    </ErrorBoundary>
  )
}

export function MarketplaceErrorFallback() {
  return (
    <div className="w-full bg-[#F8FAFC] min-h-screen">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 sm:p-10 text-center max-w-xl mx-auto mt-20">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-xl font-extrabold text-white mb-4" style={{ backgroundColor: "#0F172A" }}>T</span>
        <h1 className="text-xl font-extrabold text-slate-900">The shelf wobbled for a second</h1>
        <p className="text-sm text-slate-500 mt-2">Unable to load the marketplace. Please try again.</p>
        <button
          onClick={() => window.location.reload()}
          className="bg-amber-500 hover:bg-amber-600 text-slate-900 text-sm font-bold px-6 py-3 rounded-lg transition-colors"
        >
          Try Again
        </button>
      </div>
    </div>
  )
}
