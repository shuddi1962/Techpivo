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
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const activeDept = openDept
  const activeCat = openCat
  const firstDeptSlug = departments.length > 0 ? departments[0].slug : ""

  const deptNode = departments.find((d) => d.slug === activeDept)
  const subNode = deptNode?.subs?.find((s) => s.slug === activeCat)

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
  }

  const leaveDept = () => {
    if (!openDept) scheduleClose()
  }

  const enterCat = (slug: string) => {
    clearCloseTimer()
    setOpenCat(slug)
  }

  const leaveCat = () => {
    if (!openCat) scheduleClose()
  }

  const selectDept = (slug: string) => {
    setOpenDept(slug)
    setOpenCat(null)
  }

  const selectCat = (slug: string) => {
    setOpenCat(slug)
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

  return (
    <div
      ref={triggerRef}
      onMouseEnter={() => {
        clearCloseTimer()
        setPanelOpen(true)
        if (!openDept && firstDeptSlug) setOpenDept(firstDeptSlug)
      }}
      onMouseLeave={scheduleClose}
      className="relative shrink-0"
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
          className="marketplace-mega-dropdown absolute top-full left-1/2 -translate-x-1/2 border-t-2 border-[#FF6B00] rounded-b-2xl shadow-2xl z-50 flex animate-slide-down min-w-[800px] max-w-[1360px] w-full"
          style={{ borderTopColor: "#FF6B00" }}
        >
          <div className="w-full px-4 sm:px-6 lg:px-8">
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

            <div className="flex flex-col lg:flex-row gap-0 h-full max-h-[88vh] overflow-hidden">
              <div className="border-r border-[#E2E8F0] bg-white flex flex-col shrink-0 min-w-[240px] max-w-[320px]">
                <div className="px-4 py-2 border-b border-[#E2E8F0]">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Browse by department
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto space-y-0.5 px-1">
                  {departments.map((d) => {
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
              </div>

              <div className="flex-1 flex flex-col min-w-0">
                {activeDept ? (
                  <div className="flex-1 overflow-y-auto p-4">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1F2] text-[#FF6B00] shadow-sm border border-[#FF6B00]/20">
                        {renderDeptHeaderIcon(deptNode)}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#111827] leading-none">{deptNode?.name}</h3>
                        <p className="text-[11px] text-slate-400 leading-none">
                          {`${(deptNode?.subs || []).length} category${(deptNode?.subs || []).length != 1 ? "s" : ""}`}
                        </p>
                      </div>
                    </div>

                    {activeCat ? (
                      <div className="flex-1 overflow-y-auto pr-2">
                        <div className="flex items-center gap-2 mb-3">
                          <button
                            type="button"
                            onClick={() => setOpenCat(null)}
                            className="flex items-center gap-1.5 text-xs font-medium text-[#FF6B00] hover:text-[#e86000] transition-colors px-2 py-1 rounded hover:bg-[#FFF1F2]"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                            <span>Back to {deptNode?.name}</span>
                          </button>
                        </div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                          {subNode?.name}
                        </h4>
                        <div className="grid gap-2 lg:grid-cols-2">
                          {(subNode?.items || []).map((it) => (
                            <Link
                              key={it.slug}
                              href={`/marketplace/category/${deptNode?.slug ?? ""}/${subNode?.slug ?? ""}#leaf-${it.slug}`}
                              onClick={navigateAway}
                              className="block px-3 py-2 rounded-lg text-sm text-slate-700 transition-colors hover:bg-[#FFF1F2] hover:text-[#FF6B00] border border-transparent hover:border-[#FF6B00]/40"
                            >
                              {it.name}
                            </Link>
                          ))}
                          {(subNode?.items?.length ?? 0) === 0 && (
                            <div className="py-8 text-center">
                              <p className="text-sm text-slate-400">No items in this category yet.</p>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="grid gap-2 lg:grid-cols-2">
                        {(deptNode?.subs || []).map((s) => {
                          const active = activeCat === s.slug
                          return (
                            <div
                              key={s.slug}
                              onMouseEnter={() => enterCat(s.slug)}
                              onMouseLeave={leaveCat}
                              onClick={() => selectCat(s.slug)}
                              className={`group relative rounded-xl border p-3 transition-all duration-150 ${active ? "bg-[#FFF1F2] border-[#FF6B00] shadow-sm" : "border-transparent bg-[#F8FAFC]/25 hover:bg-[#FFF1F2] hover:border-[#FF6B00]/40"}`}
                            >
                              <Link
                                href={`/marketplace/category/${s.slug}`}
                                onClick={navigateAway}
                                className="block mb-1.5 text-sm font-bold text-[#111827] hover:text-[#FF6B00] leading-none transition-colors"
                              >
                                {s.name}
                              </Link>
                              <div className="flex flex-wrap gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                {s.items.map((it) => (
                                  <Link
                                    key={it.slug}
                                    href={`/marketplace/category/${deptNode?.slug ?? ""}/${s.slug}#leaf-${it.slug}`}
                                    onClick={navigateAway}
                                    className="inline-block rounded border border-transparent px-2 py-1 text-[11px] text-[#111827] font-medium whitespace-nowrap hover:bg-[#FF6B00]/12 hover:text-[#FF6B00] hover:border-[#FF6B00]/40 transition-all duration-150"
                                  >
                                    {it.name}
                                  </Link>
                                ))}
                                {s.items.length === 0 && (
                                  <p className="text-[10px] text-slate-400 italic">No items yet</p>
                                )}
                              </div>
                              {active && (
                                <div className="absolute -right-1 top-1 w-1.5 h-1.5 rounded-full bg-[#FF6B00]" />
                              )}
                            </div>
                          )}
                        )}
                        {(deptNode?.subs.length ?? 0) === 0 && (
                          <div className="col-span-2 py-8 text-center">
                            <p className="text-sm text-slate-400">No sub-categories yet.</p>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-6 relative rounded-xl overflow-hidden h-40 flex items-center justify-center group border border-[#E2E8F0] bg-[#F8FAFC]">
                      {promoBanners?.flash_image && promoOn ? (
                        <Link
                          href={promoBanners.specials_link || "/marketplace#flash-deals"}
                          className="absolute inset-0 w-full h-full"
                          onClick={navigateAway}
                        >
                          <img
                            src={promoBanners.flash_image}
                            alt="Flash deals"
                            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#FF6B00]/80 via-[#FF6B00]/40 to-transparent flex items-center justify-center">
                            <div className="flex items-center gap-2">
                              <Flame className="h-5 w-5 text-white" />
                              <span className="text-white font-bold text-lg">
                                {promoBanners.flash_title || "Flash Sale Specials"}
                              </span>
                            </div>
                          </div>
                        </Link>
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-sm text-slate-400">Special offers coming soon</span>
                        </div>
                      )}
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
