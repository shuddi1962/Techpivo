"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  ChevronRight, LayoutGrid, ChevronDown, Flame,
  Cpu, Smartphone, Laptop, Car, Wrench, Home, Heart, Trophy, Shirt, Baby,
  Hammer, Book, ShoppingBag, Clock, Sparkles, Monitor, Package, Globe,
  CreditCard, ShoppingCart, MapPin, Phone, Mail,
} from "lucide-react"
import type { MarketDepartment } from "@/lib/marketplace-categories"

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
    }, 150)
  }, [clearCloseTimer])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        clearCloseTimer()
        setPanelOpen(false)
        setOpenDept(null)
        onClose()
      }
    }
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node) &&
          triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
        clearCloseTimer()
        setPanelOpen(false)
        setOpenDept(null)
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
  }

  const leaveDept = () => {
    if (!openDept) scheduleClose()
  }

  const selectDept = (slug: string) => {
    setOpenDept(slug)
  }

  const navigateAway = () => {
    setPanelOpen(false)
    setOpenDept(null)
    onClose()
  }

  const togglePanel = () => {
    if (panelOpen) {
      setPanelOpen(false)
      setOpenDept(null)
    } else {
      setPanelOpen(true)
      if (firstDeptSlug) setOpenDept(firstDeptSlug)
    }
  }

  const activeColor = isPrimary ? menuBg : menuText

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
          className="marketplace-mega-dropdown absolute top-full left-0 border-t-2 border-[#FF6B00] rounded-b-2xl shadow-2xl z-[60] flex flex-col animate-slide-down w-[min(1520px,calc(100vw_-_2rem))] min-w-[860px] max-h-[calc(100vh_-_6rem)] overflow-hidden bg-white"
          style={{ borderTopColor: "#FF6B00" }}
        >
          {/* Panel header */}
          <div className="shrink-0 border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3 flex items-center justify-between">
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

          {/* Content: department rail + department detail */}
          <div className="flex flex-1 min-h-0">
            {/* Left rail - departments */}
            <div className="w-[300px] shrink-0 border-r border-[#E2E8F0] bg-white flex flex-col min-h-0">
              <div className="px-5 py-2.5 border-b border-[#E2E8F0]">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Browse by department
                </span>
              </div>
              <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1">
                {departments.map((d) => {
                  const active = activeDept === d.slug
                  const Icon = resolveDeptIcon(d)
                  const groupCount = (d.subs || []).reduce((n, s2) => n + (s2.items?.length || 0), 0)
                  return (
                    <div
                      key={d.slug}
                      onMouseEnter={() => enterDept(d.slug)}
                      onMouseLeave={leaveDept}
                      onClick={() => selectDept(d.slug)}
                      className={`flex items-center gap-3 px-3 py-2.5 min-w-0 cursor-pointer transition-all duration-150 rounded-xl ${active ? "bg-[#FFF1F2] border border-[#FF6B00]/25 text-[#FF6B00] font-semibold shadow-sm" : "bg-transparent border-transparent text-slate-700 hover:bg-[#F8FAFC]"}`}
                    >
                      {Icon && (
                        <span className="flex items-center justify-center w-6 h-6 shrink-0" style={{ color: active ? "#FF6B00" : "#94A3B8" }}>
                          <Icon size={15} />
                        </span>
                      )}
                      <span className="text-[13px] leading-tight font-semibold min-w-0 truncate">
                        {d.name}
                      </span>
                      <span className="ml-auto text-[10px] font-medium tabular-nums text-slate-400 shrink-0">
                        {groupCount || (d.subs || []).length}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Right panel - subcategories + leaves */}
            <div className="flex-1 min-w-0 flex flex-col min-h-0">
              {activeDept ? (
                <>
                  {/* Department head */}
                  <div className="shrink-0 flex items-center justify-between gap-4 px-6 pt-5 pb-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF1F2] text-[#FF6B00] shadow-sm border border-[#FF6B00]/20">
                        {renderDeptHeaderIcon(deptNode)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-extrabold text-[#111827] leading-tight truncate">{deptNode?.name}</h3>
                        <p className="text-[11px] text-slate-400 leading-tight">
                          {(deptNode?.subs || []).length} subcategories · {(deptNode?.subs || []).reduce((n, s2) => n + (s2.items?.length || 0), 0)} product groups
                        </p>
                      </div>
                    </div>
                    <Link
                      href={`/marketplace/category/${deptNode?.slug ?? ""}`}
                      onClick={navigateAway}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2.5 text-xs font-bold text-white hover:bg-black transition-colors shrink-0"
                    >
                      Shop all {deptNode?.name}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {/* Subcategory columns - roomy blocks, every leaf listed */}
                  <div className="flex-1 overflow-y-auto px-6 pb-6">
                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-7">
                      {(deptNode?.subs || []).map((s2) => (
                        <div key={s2.slug} className="min-w-0">
                          <Link
                            href={`/marketplace/category/${s2.slug}`}
                            onClick={navigateAway}
                            className="group inline-block max-w-full"
                          >
                            <span className="block text-[12px] font-extrabold uppercase tracking-wider text-[#111827] group-hover:text-[#FF6B00] transition-colors leading-snug break-words">
                              {s2.name}
                            </span>
                            <span className="mt-1.5 block h-[2px] w-8 rounded-full bg-[#FF6B00]" />
                          </Link>
                          <div className="mt-2.5 space-y-1.5">
                            {(s2.items || []).map((it) => (
                              <Link
                                key={it.slug}
                                href={`/marketplace/category/${deptNode?.slug ?? ""}/${s2.slug}/${it.slug}`}
                                onClick={navigateAway}
                                className="block text-[12.5px] leading-6 text-slate-600 hover:text-[#FF6B00] transition-colors break-words"
                                title={it.name}
                              >
                                {it.name}
                              </Link>
                            ))}
                            {(s2.items?.length || 0) === 0 && (
                              <p className="text-[11px] text-slate-400 italic leading-6">Coming soon</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center h-full px-8">
                  <div className="h-36 w-36 rounded-full border-4 border-[#F8FAFC] bg-[#F1F5F9] flex items-center justify-center mb-4">
                    <LayoutGrid className="h-11 w-11 text-slate-300" />
                  </div>
                  <h3 className="text-base font-bold text-[#111827] mb-2">Browse departments</h3>
                  <p className="text-sm text-slate-500 text-center">
                    Select a department on the left to explore its categories and products.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Promo row - pinned footer, always visible under the panel */}
          <div className="shrink-0 border-t border-[#E2E8F0] bg-white px-6 py-4">
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              {promoBanners?.flash_image && promoOn ? (
                <Link
                  href={promoBanners.specials_link || "/marketplace#flash-deals"}
                  onClick={navigateAway}
                  className="group relative rounded-xl overflow-hidden h-24 lg:h-28 block"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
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
                    className="group relative rounded-xl overflow-hidden h-24 lg:h-28 block bg-[#F8FAFC]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={d.image}
                      alt={d.name}
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent flex items-end p-3">
                      <span className="text-white text-xs font-bold truncate">Shop {d.name}</span>
                    </div>
                  </Link>
                ))}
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
