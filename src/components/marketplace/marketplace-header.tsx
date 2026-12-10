"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
  Search, Heart, User, ShoppingBasket, Menu, X,   ChevronDown, ChevronUp,
  Flame, MapPin, Phone, Mail, Truck, RefreshCcw, Headset, ShieldCheck,
  ArrowLeftRight, Cpu, Smartphone, Laptop, Car, Wrench, Monitor,
  Package, Globe, CreditCard, ShoppingCart, Home, Trophy, Shirt, Baby, Hammer,
  Book, ShoppingBag, Clock, Sparkles, Star, Gift,
} from "lucide-react"
import { MarketCategorySync, useMarketplaceTree } from "./market-category-store"
import { MarketBottomNav } from "./market-bottom-nav"
import { MarketplaceMegaMenu } from "./marketplace-mega-menu"
import { ErrorBoundary } from "./error-boundary"
import { MobilePromoNotice } from "./mobile-promo-notice"
import { MobileAnnouncement } from "./mobile-announcement"
import { MobileCategoryNav } from "./mobile-category-nav"
import { MARKETPLACE_BRAND } from "@/lib/marketplace"
import { linkOf, type MarketBanners } from "@/lib/marketplace-banners"
import { useMarketCart } from "@/lib/marketplace-cart"
import { useCompareIds } from "@/lib/marketplace-compare"
import { SuggestDropdown, useRemoteSuggest } from "./search-suggest"
import { MarketCommerce } from "./market-commerce"
import { readMarketCurrency, setMarketCurrency, MARKET_CURRENCIES, type MarketCurrency } from "@/lib/marketplace-pricing"
import { MARKET_STORE_DEFAULTS } from "@/lib/marketplace-store"
import type { MarketMobileSettings } from "@/lib/marketplace-mobile"

const NAV: Array<{ label: string; href: string; external?: boolean }> = [
  { label: "Home", href: "/marketplace" },
  { label: "Shop", href: "/marketplace/shop" },
  { label: "Deals of the Day", href: "/marketplace/deals" },
  { label: "Best Sellers", href: "/marketplace/best-sellers" },
  { label: "Top Stores", href: "/marketplace/top-stores" },
  { label: "New Arrivals", href: "/marketplace/new-arrivals" },
  { label: "Track Order", href: "/marketplace/track" },
  { label: "Blog", href: "https://techpivo.com/", external: true },
]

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

function readCurrency(): MarketCurrency {
  return readMarketCurrency()
}

export function MarketplaceHeader({
  cartCount,
  wishCount,
  onShopDept,
  hideBottomNav,
}: {
  cartCount?: number
  cartTotal?: string
  wishCount?: number
  onShopDept?: (slug: string | null) => void
  /** Hide the sticky bottom nav (used on product pages that have their own
   *  sticky purchase bar, to avoid overlapping bottom bars on mobile). */
  hideBottomNav?: boolean
}) {
  // ├──────────────────────────────────────────────────────────────────────┤
  // │ MarketplaceHeader — 3‑level cascade mega‑menu + mobile drawer       │
  // │                                                                      │
  // │ State:                                                               │
  // │   openDept    — currently highlighted department slug (hover)         │
  // │   openCat     — currently highlighted sub‑category slug (open)        │
  // │   open        — mobile drawer open state                              │
  // │   mobileExpanded — last‑expanded department slug for mobile list      │
  // │   deptOpen    — hover‑intent flag; panels close on outside‑click/Esc   │
  // │   promoBanners — live banners from site_settings (promo + flash)      │
  // │   departments — live tree fetched via useMarketplaceTree               │
  // │                                                                      │
  // │ 3‑level cascade (desktop):                                            │
  // │   L1 — department list (grid, left dept rows with subs, right flash card)   │
  // │   L2 — when a department is open → sub‑category list; each sub column reveals leaves      │
  // │   L3 — when a sub‑category is open → leaf list; back row → parent      │
  // │                                                                      │
  // │ Hover intent (deptOpen): panels stay open while mouse is over them;   │
  // │ outside‑click + Escape reset all three states (openDept/openCat/deptOpen). │
  // │                                                                      │
  // │ Mobile drawer: simple accordion of departments (subs.slice(0,4)).      │
  // │                                                                      │
  // │ Banners: promo_banners from site_settings; when set, the Black Friday │
  // │ promo switch hides promo surfaces publicly (default ON).               │
  // │                                                                      │
  // │ Live cart / wishlist counts are subscribed so badges stay correct      │
  // │ across store pages even when the page doesn't pass cartCount.          │
  // └──────────────────────────────────────────────────────────────────────┤
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [dept, setDept] = useState("")
  const [mobileExpanded, setMobileExpanded] = useState("")
const [seeMore, setSeeMore] = useState(false)
// Start with the SSR-safe default and adopt the stored currency in the
// mount effect below: initializing from localStorage here caused a
// hydration mismatch (server "USD" vs client e.g. "NGN") which crashed
// the whole store behind the route error page.
const [currency, setCurrency] = useState<MarketCurrency>("USD")

const [currencyOpen, setCurrencyOpen] = useState(false)
const [showBackToTop, setShowBackToTop] = useState(false)
  // Live, admin-editable category tree (falls back to the bundled tree).
  const departments = useMarketplaceTree()
  const currencyWrapRef = useRef<HTMLDivElement>(null)
  // The mobile drawer has its OWN currency block outside the desktop wrap —
  // without this ref the outside-click closer killed the option list on
  // mousedown (before the tap's click landed), so picking a currency in the
  // drawer silently did nothing.
  const mobileCurrencyRef = useRef<HTMLDivElement>(null)
  // Live AJAX suggestions under both search boxes — product names pop up
  // as you type; Escape / outside click / submit dismisses the panel.
  const { items: suggestItems, loading: suggestLoading } = useRemoteSuggest(query)
  const [suggestOpen, setSuggestOpen] = useState(false)
  // Mobile full-screen search sheet (live suggestions like desktop).
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const searchBoxRef = useRef<HTMLDivElement>(null)
  const mobileBoxRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (query.trim().length >= 2) setSuggestOpen(true)
    else setSuggestOpen(false)
  }, [query])
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (searchBoxRef.current && !searchBoxRef.current.contains(t) && mobileBoxRef.current && !mobileBoxRef.current.contains(t)) {
        setSuggestOpen(false)
      }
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

  // Cart badge — always derived from the live cart so it never shows stale
  // items (e.g. after the last item is removed the badge goes to zero).
  // The `cartCount` prop is intentionally ignored: it can be stale when
  // passed from a parent render, while the live cart always reflects the
  // current contents (including removals).
  const cartLines = useMarketCart()
  const liveCartCount = cartLines.reduce((s, l) => s + l.qty, 0)
  const shownCartCount = liveCartCount

  // Live wishlist count (same localStorage key the home grid writes).
  const [liveWish, setLiveWish] = useState(0)
  const compareIds = useCompareIds()
  // Signed-in shopper — same Supabase auth as the general site
  // (profiles.full_name → user_metadata → email prefix, like Header).
  const [acctName, setAcctName] = useState<string | null>(null)
  const [acctAvatar, setAcctAvatar] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const { createClient } = await import("@/lib/supabase/client")
        const supabase = createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!alive || !user) return
        let name: string | null = null
        try {
          const { data } = await supabase.from("profiles").select("full_name").eq("id", user.id).single()
          name = (data as { full_name?: string | null } | null)?.full_name || null
        } catch {
          // profile unreadable — fall back to metadata below
        }
        if (!alive) return
        const meta = (user.user_metadata || {}) as Record<string, unknown>
        if (typeof meta.avatar_url === "string" && meta.avatar_url) setAcctAvatar(meta.avatar_url)
        setAcctName(
          name ||
          (typeof meta.full_name === "string" && meta.full_name ? meta.full_name : null) ||
          user.email?.split("@")[0] ||
          "Account"
        )
      } catch {
        // logged out — generic Sign In stays
      }
    })()
    return () => {
      alive = false
    }
  }, [])
  const acctFirst = acctName ? acctName.split(" ")[0] : null
  const [deptCovers, setDeptCovers] = useState<Record<string, string>>({})
  // Admin Black Friday promo switch + promo-bar / flash-sale copy —
  // editable in Admin → Marketplace → Banners (public site_settings
  // read; promo switch hides promo surfaces publicly, default ON).
  const [promoBanners, setPromoBanners] = useState<MarketBanners | null>(null)
  const promoOn = promoBanners?.promo_enabled !== false
  // Mobile experience settings (promo notice + announcement strip) — read
  // from site_settings key "marketplace_mobile". Mobile-only surfaces.
  const [mobileSettings, setMobileSettings] = useState<MarketMobileSettings | null>(null)
  const [categoryNavOpen, setCategoryNavOpen] = useState(false)
  // Mega menu colours — driven by Admin → Marketplace → Banners ("Mega menu
  // colours"). menu_bg colours the nav bar trigger + mega panel border /
  // active row; menu_text colours nav links / buttons. Falls back to the
  // kit defaults (#1453D6 / #ffffff) when unset. Saved values reflect on the
  // storefront instantly because promoBanners refetches on focus / storage.
  const menuBg = (promoBanners?.menu_bg || "#1453D6");
  const menuText = (promoBanners?.menu_text || "#ffffff");
  const menuBgHover = menuBg === "#1453D6" ? "#0B3A9A" : menuBg;
  const isPrimary = menuBg === "#1453D6";
  const navLinkActive = isPrimary ? "hover:bg-[#EFF6FF] hover:text-[#1453D6]" : "hover:bg-[" + menuBg + "]/10 hover:text-[" + menuBg + "]";
  const navLinkCls = "px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 transition-colors " + navLinkActive;
  useEffect(() => {
    setLiveWish(readWishCount())
    setCurrency(readCurrency())
    const sync = () => {
      setLiveWish(readWishCount())
      setCurrency(readCurrency())
    }
    window.addEventListener("storage", sync)
    window.addEventListener("focus", sync)
    window.addEventListener("tp-market-currency", sync)
    // Admin-custom storefront banners (public site_settings read): the
    // mega-menu shows the same imagery as the homepage tiles, and the
    // Black Friday promo switch hides promo surfaces publicly.
    ;(async () => {
      try {
        const { createClient } = await import("@/lib/supabase/client")
        const { parseBanners } = await import("@/lib/marketplace-banners")
        const { parseMobileSettings } = await import("@/lib/marketplace-mobile")
        const [bannersRes, mobileRes] = await Promise.all([
          createClient()
            .from("site_settings")
            .select("value")
            .eq("key", "marketplace_banners")
            .maybeSingle(),
          createClient()
            .from("site_settings")
            .select("value")
            .eq("key", "marketplace_mobile")
            .maybeSingle(),
        ])
        const b = parseBanners((bannersRes as { data: { value?: unknown } | null })?.data?.value)
        if (b.departments) setDeptCovers(b.departments)
        setPromoBanners(b)
        const m = parseMobileSettings((mobileRes as { data: { value?: unknown } | null })?.data?.value)
        setMobileSettings(m)
      } catch {
        // banners/mobile unavailable — built-in photos stay, promo stays on
      }
    })()
    return () => {
      window.removeEventListener("storage", sync)
      window.removeEventListener("focus", sync)
      window.removeEventListener("tp-market-currency", sync)
    }
  }, [])
  const shownWishCount = wishCount ?? liveWish

  // Close the currency menu on outside click / Escape.
  // The mega menu handles its own closing internally.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCurrencyOpen(false)
    }
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (currencyWrapRef.current?.contains(t)) return
      if (mobileCurrencyRef.current?.contains(t)) return
      setCurrencyOpen(false)
    }
    document.addEventListener("keydown", onKey)
    document.addEventListener("mousedown", onDown)
    return () => {
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("mousedown", onDown)
    }
  }, [])

  // Prevent background scroll while the mobile drawer is open.
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  const submitSearch = (input: string | React.FormEvent) => {
    setSuggestOpen(false)
    let q: string
    if (typeof input === "string") {
      q = input.trim()
    } else {
      input.preventDefault()
      q = query.trim()
    }
    // Every submit lands on the search RESULTS page (products -> product
    // pages, categories -> category/shop pages). Never the homepage again.
    if (dept) {
      router.push(q ? `/marketplace/search?q=${encodeURIComponent(q)}&dept=${encodeURIComponent(dept)}` : `/marketplace/category/${dept}`)
    } else if (q) {
      router.push(`/marketplace/search?q=${encodeURIComponent(q)}`)
    } else {
      router.push("/marketplace/search")
    }
  }

  const pickDept = (slug: string) => {
    setDept(slug)
    if (onShopDept) {
      onShopDept(slug || null)
    } else if (slug) {
      router.push(`/marketplace/category/${slug}`)
    } else {
      router.push("/marketplace")
    }
  }

  // Back-to-top button visibility — only after a real scroll so it never
  // sits on top of hero content, and it stays under modals/drawers (z-30).
  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 600)
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const setCurrencyChoice = (code: string) => {
    setCurrency(code as MarketCurrency)
    setCurrencyOpen(false)
    setMarketCurrency(code as MarketCurrency)
  }

  const CURRENCY_LABEL: Record<string, string> = {
    USD: "US Dollar", NGN: "Nigerian Naira", EUR: "Euro", GBP: "British Pound",
    GHS: "Ghanaian Cedi", KES: "Kenyan Shilling", ZAR: "South African Rand",
    CAD: "Canadian Dollar", AUD: "Australian Dollar", INR: "Indian Rupee",
    JPY: "Japanese Yen", AED: "UAE Dirham",
  }

  const VISIBLE_DEPT_COUNT = 6
  const visibleDepartments = departments.slice(0, seeMore ? departments.length : VISIBLE_DEPT_COUNT)
  const toggleSeeMore = () => setSeeMore((v) => !v)

  return (
    <>
      {/* Mobile promotional notice bar — admin-configurable, mobile only */}
      <MobilePromoNotice
        enabled={mobileSettings?.promo_notice.enabled ?? false}
        logo={mobileSettings?.promo_notice.logo || undefined}
        heading={mobileSettings?.promo_notice.heading || undefined}
        description={mobileSettings?.promo_notice.description || undefined}
        buttonLabel={mobileSettings?.promo_notice.button_label || undefined}
        buttonUrl={mobileSettings?.promo_notice.button_url || undefined}
        showButton={mobileSettings?.promo_notice.show_button ?? true}
        showClose={mobileSettings?.promo_notice.show_close ?? true}
        bgColor={mobileSettings?.promo_notice.bg_color || undefined}
        textColor={mobileSettings?.promo_notice.text_color || undefined}
        btnBgColor={mobileSettings?.promo_notice.btn_bg_color || undefined}
        btnTextColor={mobileSettings?.promo_notice.btn_text_color || undefined}
        startAt={mobileSettings?.promo_notice.start_at || undefined}
        endAt={mobileSettings?.promo_notice.end_at || undefined}
      />

      {/* Mobile announcement strip — admin-configurable, mobile only */}
      <MobileAnnouncement
        enabled={mobileSettings?.announcement.enabled ?? false}
        text={mobileSettings?.announcement.text || undefined}
        actionText={mobileSettings?.announcement.action_text || undefined}
        actionUrl={mobileSettings?.announcement.action_url || undefined}
        bgColor={mobileSettings?.announcement.bg_color || undefined}
        textColor={mobileSettings?.announcement.text_color || undefined}
        startAt={mobileSettings?.announcement.start_at || undefined}
        endAt={mobileSettings?.announcement.end_at || undefined}
      />

      {/* Keeps the department menu in sync with Admin → Categories */}
      <MarketCategorySync />
      <MarketCommerce />
      {/* Festival strip - ultra-wide takeover banner pinned to the very top
          (Admin > Banners > "Top header strip - festival banner"). Shows the
          uploaded artwork in FULL (never cropped) and links to its destination. */}
      {(promoBanners?.festival_image || "").trim() && promoBanners ? (
        <Link
          href={linkOf(promoBanners, promoBanners.festival_image) || "/marketplace/deals"}
          className="block w-full bg-white"
          aria-label="Store festival offer"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={promoBanners.festival_image}
            alt="Store festival offer"
            className="block w-full h-auto max-h-[120px] object-cover"
          />
        </Link>
      ) : null}
      {/* utility bar — blue Limited Deal / Black Friday banner (desktop only) */}
      <div className="marketplace-promo-bar mp-bleed hidden md:block relative z-[65] w-full text-white shadow-lg border-b border-white/25" style={{ backgroundImage: `linear-gradient(90deg, ${promoBanners?.promo_bar_from || "#1668DC"}, ${promoBanners?.promo_bar_to || "#0F4FB3"})` }}>
        <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-6 lg:px-10 flex items-center justify-between h-12 text-[11px] sm:text-xs gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="marketplace-badge-pill shrink-0" style={{ backgroundColor: promoBanners?.promo_badge_bg || "#FF3B30" }}>
                {promoBanners?.promo_badge_text || "Christmas Deal"}
            </span>
            <p className="marketplace-promo-text text-white/95 hidden md:block truncate">{promoBanners?.promo_message || "Christmas Sale! Order by Dec 18 for Christmas delivery - up to 50% off tech"}</p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0 text-white/90">
              <div ref={currencyWrapRef} className="relative z-[50] group">
                <button
                  type="button"
                  onClick={() => setCurrencyOpen((o) => !o)}
                  aria-label="Switch currency"
                  aria-expanded={currencyOpen}
                  className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg px-3 py-1.5 text-white font-bold border border-white/20 bg-white/10 hover:bg-white/20 transition-all focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none shadow-sm backdrop-blur-sm"
                >
                  <span className="text-xs">{currency}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-white" />
                </button>
                {currencyOpen && (
                  <div role="listbox" className="absolute right-0 z-[9999] mt-1 w-48 rounded-xl border border-[#E2E8F0] bg-white py-2 shadow-2xl">
                    {MARKET_CURRENCIES.map((code) => (
                      <button
                        key={code}
                        type="button"
                        role="option"
                        aria-selected={currency === code}
                        onClick={() => setCurrencyChoice(code)}
                        className={`block w-full px-3 py-2 text-left text-sm font-semibold transition-colors ${currency === code ? "text-[#FF6B00] bg-[#FFF1F2] border-r-2 border-[#FF6B00]" : "text-slate-800 hover:bg-[#FFF1F2] hover:text-[#FF6B00]"}`}
                      >
                        <span className="font-medium">{code}</span>
                        <span className="ml-2 text-xs text-slate-400">{CURRENCY_LABEL[code]}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            <span className="hidden sm:inline text-white/50">|</span>
            <Link
              href="/marketplace/track"
              className="hover:text-white hidden md:inline transition-colors"
            >
              Track Order
            </Link>
            <span className="hidden md:inline text-white/50">|</span>
            <Link
              href="/marketplace/help"
              className="hover:text-white hidden md:inline transition-colors"
            >
              Help Center
            </Link>
          </div>
        </div>
      </div>

      {/* sticky main header — logo/search/menu stay visible while scrolling */}
      <header className="sticky top-0 z-50 w-full bg-white shadow-[0_2px_12px_rgba(0,0,0,0.08)]" style={{ marginBottom: 0 }}>
      {/* main bar — full width */}
      <div className="w-full bg-white">
        <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-6 lg:px-10 flex items-center justify-between gap-2 h-14 sm:h-16 md:h-20 relative">
          {/* Logo — centered on mobile */}
          <Link href="/marketplace" className="flex items-center shrink-0 self-center" aria-label="TechPivo Market home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/market-logo.svg" alt="TechPivo Market" className="h-10 w-auto sm:h-11" />
          </Link>

          {/* Mobile icons row: LOGO | WISHLIST | CART | MENU (hamburger on far right) */}
          <div className="flex items-center gap-1 shrink-0 md:hidden">
            <Link
              href="/marketplace/wishlist"
              aria-label={`Wishlist${shownWishCount > 0 ? `, ${shownWishCount} saved` : ""}`}
              className="relative flex items-center justify-center rounded-full hover:bg-[#FF6B00]/10 transition-colors h-12 w-12 shrink-0 min-h-[48px] min-w-[48px] p-2"
            >
              <Heart className="h-6 w-6 text-slate-600" />
              {shownWishCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-[#EF4444] text-white text-[10px] min-w-5 h-5 px-1 rounded-full flex items-center justify-center font-bold shadow-sm ring-2 ring-white">{shownWishCount}</span>
              )}
            </Link>
            <Link
              href="/marketplace/cart"
              aria-label={`Your basket, ${shownCartCount} item${shownCartCount === 1 ? "" : "s"}`}
              className="relative flex items-center justify-center rounded-full hover:bg-[#FF6B00]/10 transition-colors h-12 w-12 shrink-0 min-h-[48px] min-w-[48px] p-2"
            >
              <ShoppingBasket className="h-6 w-6 text-slate-600" />
              {shownCartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-[#EF4444] text-white text-[10px] min-w-5 h-5 px-1 rounded-full flex items-center justify-center font-bold shadow-sm ring-2 ring-white tabular-nums">{shownCartCount}</span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              className={`relative flex items-center justify-center rounded-full transition-all duration-200 active:scale-95 h-12 w-12 shrink-0 min-h-[48px] min-w-[48px] p-2 ${
                open
                  ? "bg-[#FF6B00] text-white ring-2 ring-[#FF6B00]/40 shadow-[0_0_0_1px_rgba(255,107,0,0.25)]"
                  : "text-slate-600 hover:bg-[#FF6B00]/10 hover:text-[#FF6B00]"
              }`}
            >
              {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
          <div ref={searchBoxRef} className="hidden md:flex flex-1 max-w-2xl relative">
          <form
            className="flex w-full h-12 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] overflow-hidden focus-within:border-[#1668DC] focus-within:ring-2 focus-within:ring-[#1668DC]/20"
            onSubmit={submitSearch}
            role="search"
          >
            <select
              aria-label="Department"
              value={dept}
              onChange={(e) => pickDept(e.target.value)}
              className="bg-transparent px-3 text-sm text-black border-r border-[#E2E8F0] focus:outline-none cursor-pointer hidden lg:block max-w-[190px]"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.slug} value={d.slug}>{d.name}</option>
              ))}
            </select>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => { if (query.trim().length >= 2) setSuggestOpen(true) }}
              className="flex-1 bg-transparent px-4 text-sm text-black placeholder:text-slate-600 focus:outline-none"
              placeholder="Search TechPivo Market — gadgets, laptops, cameras..."
            />
            <button type="submit" aria-label="Search" className={`bg-[${menuBg}] hover:opacity-90 text-[${menuText}] px-5 flex items-center justify-center transition-all duration-200 shadow-md hover:shadow-lg rounded-r-xl`}>
              <Search className="h-5 w-5" />
            </button>
          </form>
          {suggestOpen && (
            <SuggestDropdown
              items={suggestItems}
              loading={suggestLoading}
              query={query}
              onPick={() => setSuggestOpen(false)}
              onSubmitAll={() => { setSuggestOpen(false); submitSearch({ preventDefault: () => {} } as React.FormEvent) }}
            />
          )}
          </div>

          {/* Desktop icons row — wishlist, compare, cart, account */}
          <div className="hidden md:flex items-center gap-1">
            <Link href="/marketplace/wishlist" aria-label="Wishlist" className="relative p-2 rounded-full hover:bg-slate-100 flex items-center justify-center">
              <Heart className="h-6 w-6 text-slate-600" />
              {shownWishCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-[#EF4444] text-white text-[10px] min-w-5 h-5 px-1 rounded-full flex items-center justify-center font-bold shadow-sm">{shownWishCount}</span>
              )}
            </Link>
            <Link href="/marketplace/compare" aria-label={compareIds.length > 0 ? `Compare ${compareIds.length} products` : "Compare products"} className="relative p-2 rounded-full hover:bg-slate-100 flex items-center justify-center">
              <ArrowLeftRight className="h-6 w-6 text-slate-600" />
              {compareIds.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-[#EF4444] text-white text-[10px] min-w-5 h-5 px-1 rounded-full flex items-center justify-center font-bold shadow-sm">{compareIds.length}</span>
              )}
            </Link>
            <Link href="/marketplace/cart" aria-label={`Your basket, ${shownCartCount} item${shownCartCount === 1 ? "" : "s"}`} className="relative p-2 rounded-full hover:bg-slate-100 flex items-center justify-center">
              <ShoppingBasket className="h-6 w-6 text-slate-600" />
              {shownCartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-[#EF4444] text-white text-[10px] min-w-5 h-5 px-1 rounded-full flex items-center justify-center font-bold shadow-sm tabular-nums">{shownCartCount}</span>
              )}
            </Link>
            <div className="h-8 w-px bg-[#E2E8F0]" />
            <Link href={acctName ? "/marketplace/account" : "/login"} className="hidden xl:flex items-center gap-2 hover:opacity-90 p-1" aria-label={acctName ? `My marketplace account (${acctName})` : "Sign in"}>
              <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0 overflow-hidden shadow-sm border border-[#E2E8F0]">
                {acctAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={acctAvatar} alt="" className="h-full w-full object-cover" />
                ) : acctFirst ? (
                  <span className="text-sm font-extrabold text-black">{acctFirst.charAt(0).toUpperCase()}</span>
                ) : (
                  <User className="h-4 w-4 text-black" />
                )}
              </span>
              <span className="hidden xl:flex flex-col text-left max-w-[140px]">
                <span className="text-[11px] text-black uppercase leading-none">{acctFirst ? `Hi, ${acctFirst}` : "Sign In"}</span>
                <span className="text-sm font-semibold text-black leading-tight truncate">{acctName || "My Account"}</span>
              </span>
            </Link>
          </div>
        </div>
        </div>

      {/* nav bar — single row, never wraps: horizontal scroll instead of pushing content down */}
      <div className="relative hidden w-full border-b border-[#E2E8F0] shadow-sm md:block bg-white">
        <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-6 lg:px-10 hidden md:flex items-center justify-between h-14 gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <ErrorBoundary fallback={<div className="shrink-0 h-10 w-10" />}>
              <MarketplaceMegaMenu
                departments={departments}
                menuBg={menuBg}
                menuText={menuText}
                isPrimary={isPrimary}
                promoBanners={promoBanners}
                promoOn={promoOn}
                onClose={() => {}}
              />
            </ErrorBoundary>

          {/* Top-level navigation links — Home, Shop, Deals, etc. */}
          {/* Scrollable on tablet so links never overlap or clip at md widths */}
          <div className="min-w-0 md:overflow-x-auto" style={{ scrollbarWidth: "none", msOverflowStyle: "none" } as React.CSSProperties}>
            {NAV.map((item, i) => (
              <Link
                key={item.label}
                href={item.href}
                target={item.external ? "_blank" : undefined}
                rel={item.external ? "noopener" : undefined}
                className="px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-[#EFF6FF] hover:text-[#FF6B00] transition-colors whitespace-nowrap shrink-0"
              >
                {item.label}
              </Link>
            ))}
          </div>
          </div>
          {promoBanners?.specials_enabled !== false && (
            <Link
              href={promoBanners?.specials_link || "/marketplace#flash-deals"}
              className="flex items-center gap-2 bg-[#FFF1F2] text-[#FF3B30] border border-[#FF3B30]/40 px-3 py-1.5 rounded-full text-sm font-semibold hover:bg-[#FF3B30]/20 shrink-0 shadow-sm hover:shadow-md transition-all duration-200"
            >
              <Flame className="h-4 w-4 text-[#FF3B30]" />
              <span className="hidden xl:inline">{promoBanners?.specials_label || "Christmas Specials"}</span>
              <span className="xl:hidden truncate max-w-[110px]">{promoBanners?.specials_label || "Specials"}</span>
            </Link>
          )}
        </div>

        </div>
       </header>

      {/* mobile nav drawer — slides in from the left on mobile (outside header to avoid z-50 clipping) */}
      <div className="md:hidden">
        {open && (
          <div
            className="fixed inset-0 z-[60] bg-[#0F172A]/70 backdrop-blur-md transition-opacity duration-300"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
        )}
        <nav
          className={`fixed top-0 left-0 z-[70] h-full w-[92%] max-w-[380px] overflow-y-auto bg-white shadow-2xl transform transition-transform duration-300 ease-out ${open ? "translate-x-0 opacity-100" : "-translate-x-full opacity-0 pointer-events-none"}`}
          aria-label="Marketplace mobile"
          style={{ touchAction: "pan-y" }}
        >
          {/* Drawer header — premium brand bar */}
          <div className="flex items-center justify-between px-4 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/market-logo.svg" alt="TechPivo Market" className="h-8 w-auto" />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-2.5 rounded-full border border-[#E2E8F0] bg-white text-slate-600 hover:bg-[#E2E8F0] transition-all duration-200 active:scale-90 h-11 w-11 min-h-[44px] min-w-[44px] flex items-center justify-center shadow-sm"
              aria-label="Close menu"
            >
              <X className="h-6 w-6" />
            </button>
          </div>
          <div className="px-4 py-3 space-y-1">
            <div className="grid grid-cols-3 gap-2">
              {[{
                label: "Orders",
                href: "/marketplace/track",
                icon: Truck,
              }, {
                label: "Wishlist",
                href: "/marketplace/wishlist",
                icon: Heart,
              }, {
                label: "Cart",
                href: "/marketplace/cart",
                icon: ShoppingCart,
              }].map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex flex-col items-center gap-1 px-3 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-medium text-slate-600 hover:bg-white hover:text-[#FF6B00] hover:border-[#FF6B00] transition-all duration-150"
                >
                  <item.icon className="h-5 w-5 shrink-0 text-slate-500 hover:text-[#FF6B00] transition-colors" />
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* Currency switcher */}
          <div ref={mobileCurrencyRef} className="px-4 py-3 border-b border-[#E2E8F0] bg-white">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Currency</span>
                <button
                  type="button"
                  onClick={() => setCurrencyOpen((o) => !o)}
                  className="text-xs font-semibold text-[#FF6B00] hover:text-[#e86000]"
                  aria-expanded={currencyOpen}
                >
                  {currencyOpen ? "Collapse" : "Change"}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center rounded-lg bg-white border border-[#E2E8F0] px-3 py-1.5 text-sm font-semibold text-[#0F172A] shadow-sm">{currency}</span>
                <button
                  type="button"
                  onClick={() => setCurrencyOpen((o) => !o)}
                  className="p-2 rounded-full border border-[#E2E8F0] bg-white text-slate-600 hover:bg-[#FF6B00]/10 hover:text-[#FF6B00] transition-colors h-9 w-9 min-h-[36px] min-w-[36px] flex items-center justify-center"
                  aria-expanded={currencyOpen}
                  aria-label="Change currency"
                >
                  <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${currencyOpen ? "rotate-180" : ""}`} />
                </button>
                <span className="ml-auto text-[11px] text-slate-400">{CURRENCY_LABEL[currency]}</span>
              </div>
              {currencyOpen && (
                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  {MARKET_CURRENCIES.map((code) => (
                    <button
                      key={code}
                      type="button"
                      role="option"
                      aria-selected={currency === code}
                      onClick={() => setCurrencyChoice(code)}
                      className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors ${currency === code ? "border-[#FF6B00] bg-[#FFF1F2] text-[#FF6B00]" : "border-[#E2E8F0] bg-white text-slate-700 hover:border-[#FF6B00]/50 hover:bg-[#FFF1F2]"}`}
                    >
                      <span className="text-[12px] font-semibold">{code}</span>
                      <span className="text-[9.5px] text-slate-400 leading-tight line-clamp-1">{CURRENCY_LABEL[code]}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Main navigation */}
          <div className="px-4 py-3 space-y-1">
            {NAV.map((item) => {
              const isExternal = item.external;
              const cls = "px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 transition-colors flex items-center gap-2 " + (isPrimary ? "hover:bg-[#EFF6FF] hover:text-[#1453D6]" : "hover:bg-[" + menuBg + "]/10 hover:text-[" + menuBg + "]");
              return isExternal ? (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener"
                  onClick={() => setOpen(false)}
                  className={cls}
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cls}
                >
                  {item.label}
                </Link>
              )
            })}
          </div>

          {/* Customer pages */}
          <div className="px-4">
            <div className="flex items-center gap-2 px-3 py-2 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Account &amp; help</span>
            </div>
            <div className="px-2 space-y-0.5">
              {[
                { label: "My Account", href: acctName ? "/marketplace/account" : "/login", icon: User },
                { label: "My Orders", href: "/marketplace/track", icon: Clock },
                { label: "Wishlist", href: "/marketplace/wishlist", icon: Heart },
                { label: "Shopping Cart", href: "/marketplace/cart", icon: ShoppingCart },
                { label: "Contact Us", href: "/contact", icon: Mail },
                { label: "Help Centre", href: "/marketplace/help", icon: Headset },
                { label: "About Us", href: "/about", icon: Package },
                { label: "Privacy Policy", href: "/privacy-policy", icon: ShieldCheck },
                { label: "Terms and Conditions", href: "/terms-of-use", icon: Book },
              ].map((item) => {
                const cls = "flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 transition-colors hover:bg-[#FFF1F2] hover:text-[#FF6B00]";
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cls}
                  >
                    <item.icon className="h-4 w-4 shrink-0 text-slate-500" />
                    {item.label}
                  </Link>
                )
              })}
            </div>
          </div>

          <div className="pb-8" />
        </nav>
      </div>

      {/* sticky bottom mobile nav — shared across all marketplace pages */}
      {!hideBottomNav && (
        <MarketBottomNav
          onSearchToggle={() => {
            // Open the live-search sheet instead of dead-ending on the
            // homepage - same suggestions as desktop, real result pages.
            setMobileSearchOpen(true)
            setOpen(false)
          }}
          onCategoryOpen={() => {
            setCategoryNavOpen(true)
            setOpen(false)
          }}
        />
      )}

      {/* Mobile live-search sheet */}
      {mobileSearchOpen && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-white lg:hidden" role="dialog" aria-label="Search TechPivo Market">
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] p-3">
            <button
              type="button"
              aria-label="Close search"
              onClick={() => setMobileSearchOpen(false)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
            <form
              className="relative flex flex-1 items-center rounded-full border border-[#CBD5E1] bg-white"
              onSubmit={(e) => {
                e.preventDefault()
                setMobileSearchOpen(false)
                submitSearch(query)
              }}
            >
              <Search className="ml-3 h-4 w-4 shrink-0 text-slate-400" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search products, categories..."
                aria-label="Search TechPivo Market"
                className="h-10 w-full min-w-0 rounded-full bg-transparent px-2 text-sm text-[#0F172A] outline-none placeholder:text-slate-400"
              />
              <button type="submit" aria-label="Search" className="mr-1 flex h-9 shrink-0 items-center justify-center rounded-full bg-[#FF6B00] px-4 text-white">
                <Search className="h-4 w-4" />
              </button>
            </form>
          </div>
          <div className="relative flex-1 overflow-y-auto">
            <div className="relative mx-3 mt-2">
              <SuggestDropdown
                items={suggestItems}
                loading={suggestLoading}
                query={query}
                onPick={() => setMobileSearchOpen(false)}
                onSubmitAll={() => {
                  setMobileSearchOpen(false)
                  submitSearch(query)
                }}
              />
            </div>
            <div className="px-4 py-4 text-xs text-slate-400">
              Tip: press Enter to see every match - products, categories and shops.
            </div>
          </div>
        </div>
      )}
      {/* Back-to-top button — mobile/tablet only, sits above bottom nav */}
      {showBackToTop && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Scroll to top"
          className="fixed bottom-[76px] md:bottom-6 right-3 z-30 w-10 h-10 rounded-full bg-[#0F172A]/85 text-white flex items-center justify-center shadow-lg opacity-80 hover:opacity-100 transition-all hover:bg-[#FF6B00] active:scale-95"
        >
          <ChevronUp className="h-5 w-5" />
        </button>
      )}

      {/* Mobile category nav overlay — Temu-style split category discovery */}
      {categoryNavOpen && (
        <MobileCategoryNav onClose={() => setCategoryNavOpen(false)} />
      )}
    </>
    )
  }

const PERKS = [
  { icon: Truck, title: "Free Shipping", copy: "On all orders over $35" },
  { icon: RefreshCcw, title: "Money Guarantee", copy: "30-day easy returns" },
  { icon: Headset, title: "Online Support 24/7", copy: "Dedicated care team" },
  { icon: ShieldCheck, title: "Secure Payments", copy: "Encrypted checkout" },
]

export function MarketplaceFooter() {
  const [email, setEmail] = useState("")
  const [subMsg, setSubMsg] = useState("")
  const [subBusy, setSubBusy] = useState(false)
  // Live, admin-editable department tree.
  const departments = useMarketplaceTree()
  // Store contact info — editable in Admin → Marketplace → Banners
  // ("Store contact info"), reflected here live.
  const [store, setStore] = useState(MARKET_STORE_DEFAULTS)
  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const { createClient } = await import("@/lib/supabase/client")
        const { sanitizeStore } = await import("@/lib/marketplace-store")
        const { data } = await createClient()
          .from("site_settings")
          .select("value")
          .eq("key", "marketplace_store")
          .maybeSingle()
        if (alive) setStore(sanitizeStore((data as { value?: unknown } | null)?.value))
      } catch {
        // offline — defaults stay
      }
    }
    load()
    window.addEventListener("focus", load)
    return () => {
      alive = false
      window.removeEventListener("focus", load)
    }
  }, [])
  const subscribe = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = email.trim()
    if (!trimmed || subBusy) return
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setSubMsg("Please enter a valid email address.")
      return
    }
    setSubBusy(true)
    setSubMsg("")
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok) {
        setSubMsg("You're in — watch your inbox for tech drops.")
        setEmail("")
      } else {
        setSubMsg(data?.error || "Subscription failed. Try again.")
      }
    } catch {
      setSubMsg("Subscription failed. Try again.")
    } finally {
      setSubBusy(false)
    }
  }
  return (
    <footer className="mt-12 w-full mp-bleed overflow-x-hidden bg-[#0F172A] pb-[calc(env(safe-area-inset-bottom)+4rem)] sm:pb-8 md:pb-12">
      {/* perks strip — full width, 2 per row on phones */}
      <div className="w-full border-y border-white/10 bg-[#0F172A]/40 overflow-x-hidden">
        <div className="mx-auto grid w-full max-w-[1440px] grid-cols-2 gap-x-4 gap-y-5 px-3 py-6 sm:gap-8 sm:px-6 md:grid-cols-2 lg:grid-cols-4 lg:px-10 overflow-x-hidden">
          {PERKS.map((p) => (
            <div key={p.title} className="flex items-center gap-2.5 sm:gap-3">
              <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl border border-[#EF4444] bg-[#0F172A]/30 text-[#EF4444]">
                <p.icon className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <h4 className="text-[13px] sm:text-sm font-semibold text-white leading-tight">{p.title}</h4>
                <p className="text-[10.5px] sm:text-[11px] text-white/70 leading-tight">{p.copy}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* main footer — formal charcoal */}
      <div className="w-full text-white" style={{ background: "linear-gradient(180deg, " + MARKETPLACE_BRAND.navy + " 0%, " + MARKETPLACE_BRAND.navyDeep + " 100%)" }}>
        <div className="mx-auto w-full max-w-[1440px] grid grid-cols-1 gap-8 px-3 py-8 sm:px-6 md:grid-cols-2 lg:grid-cols-4 lg:px-10 overflow-x-hidden">
          {/* Column 1: Logo + description + contact */}
          <div className="space-y-4 lg:col-span-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex rounded-xl bg-white px-2.5 py-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/market-logo.svg" alt="TechPivo Market" className="h-9 w-auto" />
            </span>
          </div>
            <p className="text-sm leading-relaxed text-white/90">Curated tech products, reviewed by the TechPivo editorial team. Every purchase supports independent tech journalism.</p>
            {store.contact_visible !== false && (
            <div className="space-y-2 text-sm text-white/80">
              <div className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1668DC]" /><span className="max-w-full truncate text-white">{store.address}</span></div>
              <div className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0 text-[#1668DC]" /><span className="truncate text-white">{store.phone}</span></div>
              <div className="flex items-center gap-2"><Mail className="h-4 w-4 shrink-0 text-[#1668DC]" /><span className="truncate text-white">{store.email}</span></div>
            </div>
            )}
          </div>
          {/* Column 2: Shop departments — always visible */}
          <div className="space-y-4 lg:col-span-1">
            <h5 className="mb-3 text-sm font-bold uppercase tracking-wider text-white">Shop</h5>
            <ul className="grid grid-cols-1 gap-2 text-sm text-white/90">
              {departments.map((d) => (
                <li key={d.slug}><Link className="transition-colors hover:text-white" href={"/marketplace/category/" + d.slug}>{d.name}</Link></li>
              ))}
            </ul>
          </div>
          {/* Column 3: Customer service — always visible */}
          <div className="space-y-4 lg:col-span-1">
            <h5 className="mb-3 text-sm font-bold uppercase tracking-wider text-white">Customer Service</h5>
            <ul className="grid grid-cols-1 gap-2 text-sm text-white/90">
              <li><Link className="transition-colors hover:text-white" href="/marketplace/help">Help Center</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/marketplace/faq">FAQ</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/marketplace/track">Order Tracking</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/marketplace/cart">Your Cart</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/marketplace/wishlist">Your Wishlist</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/marketplace/compare">Compare Products</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/marketplace/faq">Returns & Warranty</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/privacy-policy">Privacy Policy</Link></li>
              <li><Link className="transition-colors hover:text-white" href="/terms-of-use">Terms of Use</Link></li>
              <li><a className="transition-colors hover:text-white" href="https://techpivo.com/" target="_blank" rel="noopener">Blog</a></li>
            </ul>
          </div>
          {/* Column 4: Newsletter — premium */}
          <div className="space-y-4 lg:col-span-1">
            <h5 className="mb-3 text-sm font-semibold uppercase tracking-wider text-white">Newsletter</h5>
            <p className="mb-3 text-sm text-white/90">Weekly tech drops and member coupons.</p>
            <form className="space-y-2" onSubmit={subscribe} noValidate>
              {/* Input + button share one row at every size so the submit
                  button is always visible (and never under the back-to-top). */}
              <div className="flex items-stretch gap-2">
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 sm:px-4 sm:py-3 text-sm text-white placeholder:text-white/50 focus:border-[#1668DC] focus:outline-none focus:ring-1 focus:ring-[#1668DC]"
                  placeholder="Your email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  aria-label="Email address"
                  required
                />
                <button
                  className="shrink-0 rounded-lg bg-[#EF4444] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#DC2626] disabled:opacity-60"
                  type="submit"
                  disabled={subBusy}
                >
                  {subBusy ? "..." : "Subscribe"}
                </button>
              </div>
              {subMsg && <p className="text-sm text-white/70" role="status">{subMsg}</p>}
            </form>
          </div>
        </div>
      </div>
      {/* bottom bar — full width (desktop only; hidden on mobile to avoid extra space above search bar) */}
      <div className="hidden md:block w-full text-white overflow-x-hidden" style={{ background: MARKETPLACE_BRAND.navyDeep }}>
        <div className="mx-auto flex w-full max-w-[1440px] flex-col items-center justify-between gap-3 px-3 py-5 text-sm sm:flex-row sm:px-6 sm:text-base lg:px-10 overflow-x-hidden">
          <p className="text-sm text-white/70">© {new Date().getFullYear()} TechPivo Market. All rights reserved.</p>
          <p className="text-sm leading-relaxed text-white/60 text-center sm:text-left">Quality-checked products · secure payment · tracked delivery on every order.</p>
        </div>
      </div>
    </footer>
  )
}
