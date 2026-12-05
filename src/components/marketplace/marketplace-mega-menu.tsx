"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  ChevronLeft, ChevronRight, LayoutGrid, ChevronDown, Flame,
  Cpu, Smartphone, Laptop, Car, Wrench, Home, Heart, Trophy, Shirt, Baby,
  Hammer, Book, ShoppingBag, Clock, Sparkles, Monitor, Package, Globe,
  CreditCard, ShoppingCart, MapPin, Phone, Mail,
} from "lucide-react"
import type { MarketDepartment } from "@/lib/marketplace-categories"
import { MarketPrice } from "./market-price"

interface MarketplaceMegaMenuProps {
  departments: MarketDepartment[]
  menuBg: string
  menuText: string
  isPrimary: boolean
  promoBanners: { flash_image?: string; specials_link?: string; flash_title?: string } | null
  promoOn: boolean
  onClose: () => void
}

function resolveDeptIcon(d: MarketDepartment) {
  const ICON_MAP: Record<string, any> = {
    Cpu, Smartphone, Laptop, Car, Wrench, Home, Heart, Trophy, Shirt, Baby,
    Hammer, Book, ShoppingBag, Clock, Sparkles, Monitor, Package, Globe,
    CreditCard, ShoppingCart, Flame, MapPin, Phone, Mail,
  }
  if (d.icon && ICON_MAP[d.icon]) return ICON_MAP[d.icon]
  const nameKey = d.name.toLowerCase()
  const slugKey = d.slug.toLowerCase()
  const fallback: Record<string, string> = {
    "consumer electronics": "Cpu",
    "electronics": "Cpu",
    "phones": "Smartphone",
    "phone": "Smartphone",
    "mobile": "Smartphone",
    "computer": "Laptop",
    "laptop": "Laptop",
    "automobiles": "Car",
    "motorcycles": "Car",
    "auto": "Car",
    "home improvement": "Wrench",
    "tools": "Wrench",
    "women's clothing": "Shirt",
    "womens clothing": "Shirt",
    "women": "Shirt",
    "men's clothing": "Shirt",
    "mens clothing": "Shirt",
    "men": "Shirt",
    "fashion": "Shirt",
    "clothing": "Shirt",
    "beauty": "Sparkles",
    "health": "Heart",
    "health beauty": "Sparkles",
    "skincare": "Sparkles",
    "makeup": "Sparkles",
    "hair care": "Sparkles",
    "jewelry": "Clock",
    "watches": "Clock",
    "watch": "Clock",
    "sports": "Trophy",
    "outdoors": "Trophy",
    "sports & outdoors": "Trophy",
    "home & garden": "Home",
    "home garden": "Home",
    "home": "Home",
    "garden": "Home",
    "furniture": "Home",
    "pet supplies": "Package",
    "pet": "Package",
    "baby": "Baby",
    "kids": "Baby",
    "toys": "Baby",
    "toys kids": "Baby",
    "bags": "ShoppingBag",
    "luggage": "ShoppingBag",
    "handbags": "ShoppingBag",
    "shoes": "ShoppingBag",
    "footwear": "ShoppingBag",
    "books": "Book",
    "media": "Book",
  }
  for (const key of Object.keys(fallback)) {
    if (nameKey.includes(key) || slugKey.includes(key)) {
      const ic = fallback[key]
      if (ic && ICON_MAP[ic]) return ICON_MAP[ic]
    }
  }
  return undefined
}

export function MarketplaceMegaMenu({
  departments,
  menuBg,
  menuText,
  isPrimary,
  promoBanners,
  promoOn,
  onClose,
}: MarketplaceMegaMenuProps) {
  const [panelOpen, setPanelOpen] = useState(false)
  const [openDept, setOpenDept] = useState<string | null>(null)
  const [openCat, setOpenCat] = useState<string | null>(null)
  // Products preview: hovering/clicking a subcategory shows ITS products
  // inside the panel instead of navigating away.
  const [previewSub, setPreviewSub] = useState<{ dept: string; slug: string; name: string } | null>(null)
  const [previewProducts, setPreviewProducts] = useState<Array<{ id: string; name: string; image: string; price: number | null; oldPrice: number | null }>>([])
  const previewCache = useRef(new Map<string, typeof previewProducts>())
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const activeDept = openDept
  const firstDeptSlug = departments.length > 0 ? departments[0].slug : ""

  const deptNode = departments.find((d) => d.slug === activeDept)

  const clearCloseTimer = useCallback(() => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }, [])

  const scheduleClose = useCallback(() => {
    clearCloseTimer()
    closeTimer.current = setTimeout(() => {
      setPanelOpen(false)
      setOpenDept(null)
      setOpenCat(null)
    }, 150)
  }, [clearCloseTimer])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        clearCloseTimer()
        setPanelOpen(false)
        setOpenDept(null)
        setOpenCat(null)
        onClose()
      }
    }
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node) &&
          triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
        clearCloseTimer()
        setPanelOpen(false)
        setOpenDept(null)
        setOpenCat(null)
        onClose()
      }
    }
    document.addEventListener("keydown", onKey)
    document.addEventListener("mousedown", onDown)
    return () => {
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("mousedown", onDown)
      clearCloseTimer()
    }
  }, [onClose, clearCloseTimer])

  const enterDept = (slug: string) => {
    clearCloseTimer()
    setOpenDept(slug)
    setOpenCat(null)
    setPreviewSub(null)
    setPreviewProducts([])
  }

  // Load a subcategory's own products into the panel (cached). Hovering or
  // clicking a subcategory calls this — it never navigates.
  const previewSubProducts = useCallback(
    (sub: { dept: string; slug: string; name: string }, delay = 120) => {
      if (previewTimer.current) clearTimeout(previewTimer.current)
      previewTimer.current = setTimeout(async () => {
        setPreviewSub(sub)
        const cached = previewCache.current.get(sub.slug)
        if (cached) {
          setPreviewProducts(cached)
          return
        }
        try {
          const { createClient } = await import("@/lib/supabase/client")
          const { marketImage } = await import("@/lib/marketplace-images")
          const { data } = await createClient()
            .from("affiliate_products")
            .select("id,product_name,product_image_url,sale_price,original_price")
            .eq("is_active", true)
            .eq("subcategory_slug", sub.slug)
            .limit(8)
          const rows = ((data || []) as Array<{
            id: string; product_name: string; product_image_url: string | null; sale_price: number | null; original_price: number | null
          }>).map((p) => ({
            id: p.id,
            name: p.product_name,
            image: marketImage(p.product_image_url),
            price: p.sale_price ?? p.original_price ?? null,
            oldPrice: p.original_price && p.original_price > (p.sale_price ?? p.original_price) ? p.original_price : null,
          }))
          previewCache.current.set(sub.slug, rows)
          setPreviewProducts(rows)
        } catch {
          setPreviewProducts([])
        }
      }, delay)
    },
    []
  )

  const leaveDept = () => {
    if (!openDept) scheduleClose()
  }

  const selectDept = (slug: string) => {
    setOpenDept(slug)
    setOpenCat(null)
  }

  const navigateAway = () => {
    setPanelOpen(false)
    setOpenDept(null)
    setOpenCat(null)
    onClose()
  }

  const togglePanel = () => {
    if (panelOpen) {
      setPanelOpen(false)
      setOpenDept(null)
      setOpenCat(null)
    } else {
      setPanelOpen(true)
      if (firstDeptSlug) setOpenDept(firstDeptSlug)
    }
  }

  const activeColor = isPrimary ? menuBg : menuText
  const [showAllDepts, setShowAllDepts] = useState(false)
  const visibleDepts = showAllDepts ? departments : departments.slice(0, 10)

  return (
    <div
      ref={triggerRef}
      className="relative shrink-0 z-50"
    >
      <button
        onClick={togglePanel}
        onMouseEnter={() => {
          clearCloseTimer()
          setPanelOpen(true)
          if (!openDept && firstDeptSlug) setOpenDept(firstDeptSlug)
        }}
        className="mega-btn flex items-center gap-2 font-semibold text-sm cursor-pointer bg-[#FF6B00] text-[#0F172A] px-4 py-2.5 rounded-xl hover:bg-[#e86000] transition-colors shadow-sm"
      >
        <LayoutGrid className="h-4 w-4 text-[#0F172A]" />
        <span>All Departments</span>
        <ChevronDown
          className={`h-4 w-4 transition-transform ${panelOpen ? "rotate-180" : ""} text-[#0F172A]`}
        />
      </button>

          {panelOpen && (
        <div
          ref={menuRef}
          onMouseEnter={clearCloseTimer}
          onMouseLeave={scheduleClose}
          className="marketplace-mega-dropdown absolute top-full left-0 border-t-2 border-[#FF6B00] rounded-b-2xl shadow-2xl z-[60] flex animate-slide-down min-w-[800px] max-w-[1360px] w-full"
          style={{ borderTopColor: "#FF6B00" }}
        >
          <div className="w-full px-4 sm:px-6 lg:px-8 max-w-[1360px] mx-auto">
            <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LayoutGrid className="h-4 w-4 text-[#FF6B00]" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  All Departments
                </span>
              </div>
              {openDept && (
                <button
                  onClick={() => setOpenDept(null)}
                  className="text-xs font-medium text-[#FF6B00] hover:text-[#e86000] px-2 py-1 rounded hover:bg-[#FFF1F2] transition-colors"
                >
                  <span>Back to all departments</span>
                </button>
              )}
            </div>

            <div className="flex flex-col lg:flex-row gap-0 h-full max-h-[88vh]">
              <div className="border-r border-[#E2E8F0] bg-white flex flex-col shrink-0 min-w-[240px] max-w-[320px]">
                <div className="px-4 py-2 border-b border-[#E2E8F0]">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Browse by department
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto space-y-0.5 px-1">
                  {visibleDepts.map((d) => {
                    const active = activeDept === d.slug
                    const Icon = resolveDeptIcon(d)
                    return (
                      <div
                        key={d.slug}
                        onMouseEnter={() => enterDept(d.slug)}
                        onMouseLeave={leaveDept}
                        onClick={() => selectDept(d.slug)}
                        className={`flex items-center gap-3 px-3 py-2.5 min-w-0 cursor-pointer transition-all duration-150 rounded-xl ${active ? "bg-[#FFF1F2] border border-[#FF6B00]/20 text-[#FF6B00] font-semibold" : "bg-transparent border-transparent text-slate-700 hover:bg-[#F8FAFC]"}`}
                      >
                        {Icon && (
                          <span className="flex items-center justify-center w-5 h-5 shrink-0" style={{ color: active ? "#FF6B00" : "#cbd5e1" }}>
                            <Icon size={13} />
                          </span>
                        )}
                        <span className={`text-sm truncate leading-none ${active ? "font-semibold" : "font-medium"}`}>
                          {d.name}
                        </span>
                        <span className="ml-auto text-[10px] font-medium" style={{ color: active ? "#FF6B00" : "#94a3b8" }}>
                          {(d.subs || []).length}
                        </span>
                      </div>
                    )
                  })}
                </div>
                {departments.length > 10 && (
                  <button
                    type="button"
                    onClick={() => setShowAllDepts((v) => !v)}
                    className="mx-2 mb-2 mt-1 flex items-center justify-center gap-1 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-semibold text-slate-600 hover:border-[#FF6B00]/40 hover:text-[#FF6B00] transition-colors"
                  >
                    {showAllDepts ? "Show Less" : `See More +`}
                  </button>
                )}
              </div>

              <div className="flex-1 flex flex-col min-w-0">
                {activeDept ? (
                  <div className="flex-1 overflow-y-auto p-5">
                    {/* Department head */}
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1F2] text-[#FF6B00] shadow-sm border border-[#FF6B00]/20">
                          {renderDeptHeaderIcon(deptNode)}
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-[#111827] leading-none">{deptNode?.name}</h3>
                          <p className="text-[11px] text-slate-400 leading-none">
                            {`${(deptNode?.subs || []).length} subcategories ${(deptNode?.subs || []).reduce((n, s2) => n + (s2.items?.length || 0), 0)} products groups`}
                          </p>
                        </div>
                      </div>
                      <Link
                        href={`/marketplace/category/${deptNode?.slug ?? ""}`}
                        onClick={navigateAway}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white hover:bg-black transition-colors shrink-0"
                      >
                        Shop all {deptNode?.name}
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    {/* Subcategory columns — hover/click a subcategory shows
                        ITS products inside the panel (never navigates); every
                        leaf is listed (nothing hidden or cut off). */}
                    {previewSub ? (
                      <div>
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => { setPreviewSub(null); setPreviewProducts([]) }}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF6B00] hover:text-[#e86000]"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" /> Back to {deptNode?.name} categories
                          </button>
                          <Link
                            href={`/marketplace/category/${previewSub.slug}`}
                            onClick={navigateAway}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-bold text-white hover:bg-black transition-colors"
                          >
                            View all {previewSub.name} <ChevronRight className="h-3 w-3" />
                          </Link>
                        </div>
                        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Products in {previewSub.name}
                        </p>
                        {previewProducts.length === 0 ? (
                          <p className="text-[12px] text-slate-400 italic">Loading products…</p>
                        ) : (
                          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            {previewProducts.map((p) => (
                              <Link
                                key={p.id}
                                href={/^[0-9a-f-]{36}$/i.test(p.id) ? `/marketplace/product/${p.id}` : `/marketplace/category/${previewSub.slug}`}
                                onClick={navigateAway}
                                className="group/p min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-2 transition-colors hover:border-[#FF6B00]/40"
                              >
                                <span className="block aspect-square w-full overflow-hidden rounded-lg bg-[#F8FAFC]">
                                  {p.image ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={p.image} alt="" loading="lazy" className="h-full w-full object-contain" />
                                  ) : null}
                                </span>
                                <span className="mt-1.5 block line-clamp-2 text-[11px] font-medium leading-tight text-slate-700">
                                  {p.name}
                                </span>
                                <span className="mt-0.5 block text-[12px] font-extrabold text-[#0F172A]">
                                  {p.price != null ? <MarketPrice usd={p.price} /> : null}
                                </span>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-6">
                      {(deptNode?.subs || []).map((s2) => (
                        <div key={s2.slug} className="min-w-0">
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => previewSubProducts({ dept: deptNode?.slug ?? "", slug: s2.slug, name: s2.name }, 0)}
                            onMouseEnter={() => previewSubProducts({ dept: deptNode?.slug ?? "", slug: s2.slug, name: s2.name })}
                            onKeyDown={(e) => { if (e.key === "Enter") previewSubProducts({ dept: deptNode?.slug ?? "", slug: s2.slug, name: s2.name }, 0) }}
                            className="group/s flex cursor-pointer items-center gap-1.5 mb-2.5"
                          >
                            <span className="text-[12px] font-extrabold uppercase tracking-wider text-[#111827] group-hover/s:text-[#FF6B00] transition-colors">
                              {s2.name}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 text-slate-300 transition-transform group-hover/s:translate-x-0.5 group-hover/s:text-[#FF6B00]" />
                          </div>
                          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                            {(s2.items || []).map((it) => (
                              <Link
                                key={it.slug}
                                href={`/marketplace/category/${it.slug}`}
                                onClick={navigateAway}
                                className="block text-[13px] text-slate-600 hover:text-[#FF6B00] leading-snug transition-colors"
                              >
                                {it.name}
                              </Link>
                            ))}
                            {(s2.items?.length || 0) === 0 && (
                              <p className="text-[11px] text-slate-400 italic">Coming soon</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    )}

                    {/* Promo image row */}
                    <div className="mt-6 grid grid-cols-2 lg:grid-cols-3 gap-3">
                      {promoBanners?.flash_image && promoOn ? (
                        <Link
                          href={promoBanners.specials_link || "/marketplace#flash-deals"}
                          onClick={navigateAway}
                          className="group relative rounded-xl overflow-hidden h-28 lg:h-32 block"
                        >
                          <img
                            src={promoBanners.flash_image}
                            alt="Christmas Specials"
                            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent flex items-end p-3">
                            <span className="flex items-center gap-1.5 text-white text-xs font-bold">
                              <Flame className="h-3.5 w-3.5" />
                              {promoBanners.flash_title || "Christmas Specials"}
                            </span>
                          </div>
                        </Link>
                      ) : null}
                      {departments
                        .filter((d) => d.slug !== activeDept && d.image)
                        .slice(0, promoBanners?.flash_image && promoOn ? 2 : 3)
                        .map((d) => (
                          <Link
                            key={`promo-${d.slug}`}
                            href={`/marketplace/category/${d.slug}`}
                            onClick={navigateAway}
                            className="group relative rounded-xl overflow-hidden h-28 lg:h-32 block bg-[#F8FAFC]"
                          >
                            {d.image ? (
                              <img
                                src={d.image}
                                alt={d.name}
                                loading="lazy"
                                className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : null}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent flex items-end p-3">
                              <span className="text-white text-xs font-bold truncate">Shop {d.name}</span>
                            </div>
                          </Link>
                        ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto p-4 flex flex-col items-center justify-center h-full">
                    <div className="h-40 w-40 rounded-full border-4 border-[#F8FAFC] bg-[#F1F5F9] flex items-center justify-center mb-4">
                      <LayoutGrid className="h-12 w-12 text-slate-300" />
                    </div>
                    <h3 className="text-base font-bold text-[#111827] mb-2">Browse departments</h3>
                    <p className="text-sm text-slate-500 text-center px-8">
                      Select a department on the left to explore its categories and products.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function renderDeptHeaderIcon(deptNode: MarketDepartment | undefined) {
  if (!deptNode) return <ChevronRight size={16} className="text-slate-400" />
  const Icon = resolveDeptIcon(deptNode)
  return Icon ? <Icon size={22} /> : <ChevronRight size={16} className="text-slate-400" />
}
