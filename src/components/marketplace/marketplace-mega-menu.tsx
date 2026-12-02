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
        className="mega-btn text-white h-10 px-4 flex items-center gap-2 font-semibold text-sm cursor-pointer bg-[#FF6B00] rounded-xl hover:bg-[#e86000] transition-colors"
      >
        <LayoutGrid className="h-4 w-4 text-white" />
        <span>All Departments</span>
        <ChevronDown
          className={`h-4 w-4 transition-transform ${panelOpen ? "rotate-180" : ""} text-white`}
        />
      </button>

      {panelOpen && (
        <div
          ref={menuRef}
          onMouseEnter={clearCloseTimer}
          onMouseLeave={scheduleClose}
          className="marketplace-mega-dropdown absolute top-full left-1/2 -translate-x-1/2 border-t-2 rounded-b-2xl shadow-2xl z-50 flex animate-slide-down min-w-[700px] max-w-[1280px] w-full"
          style={{ borderTopColor: menuBg }}
        >
          <div className="w-full px-4 sm:px-6 lg:px-8">
            <div className="border border-t-0 border-[#E2E8F0] bg-white p-6 lg:p-8 max-h-[86vh] overflow-y-auto">
              <div className="flex flex-col lg:flex-row h-full gap-0">
                {/* Panel 1 — Departments */}
                <div className="min-w-[200px] max-w-[280px] border-r border-[#E2E8F0] flex flex-col shrink-0">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0]">
                    <div className="flex items-center gap-2">
                      <LayoutGrid
                        className={
                          "h-4 w-4" +
                          (isPrimary ? " text-[#FF6B00]" : ` text-[${menuText}]`)
                        }
                      />
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        All Departments
                      </span>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto py-1 space-y-0.5">
                    {departments.map((d) => {
                      const active = activeDept === d.slug
                      const Icon = resolveDeptIcon(d)
                      const cls =
                        "flex items-center gap-3 px-4 py-2.5 min-w-0 cursor-pointer transition-all duration-150" +
                        (active
                          ? ` text-[${activeColor}] bg-[${menuBg}] border border-[${menuBg}]/50 rounded-xl`
                          : " text-slate-700 border border-transparent rounded-xl")
                      const iconColor = active ? activeColor : "#94a3b8"
                      const iconCls = active ? `text-[${activeColor}]` : "text-slate-400"
                      return (
                          <div
                            key={d.slug}
                            onMouseEnter={() => enterDept(d.slug)}
                            onMouseLeave={leaveDept}
                            onClick={() => selectDept(d.slug)}
                            className={cls}
                          >
                            {Icon && (
                              <span className="flex items-center gap-2 px-1" style={{ color: iconColor }}>
                                <Icon size={13} className={iconCls} />
                              </span>
                            )}
                            <span className="text-sm font-semibold truncate leading-none min-w-0">{d.name}</span>
                            {/* inline subcategory chips — responsive, before the arrow */}
                            {(d.subs || []).slice(0, 3).map((sub) => (
                              <span
                                key={sub.slug}
                                className="ml-1.5 inline-block shrink-0 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:text-[#FF6B00] hover:bg-[#FFF1F2] transition-colors"
                                title={sub.name}
                              >
                                {sub.name}
                              </span>
                            ))}
                            {(d.subs || []).length > 3 ? (
                              <span className="ml-1.5 inline-block shrink-0 text-[10px] font-medium text-slate-400">+{(d.subs || []).length - 3}</span>
                            ) : null}
                            <ChevronRight
                              size={10}
                              className={`ml-2 shrink-0 ${iconCls}`}
                            />
                          </div>
                      )
                    })}
                  </div>
                </div>

                {/* Panels 2 + 3 — subcategories + leaves */}
                <div className="flex-1 flex flex-col">
                  {activeDept ? (
                    <div className="flex-1 overflow-y-auto p-4">
                      <div className="flex items-center gap-3 mb-4">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1F2] text-[#FF3B30] shadow-sm border border-[#FF3B30]/20">
                          {renderDeptHeaderIcon(deptNode)}
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-[#111827] leading-none">{deptNode?.name}</h3>
                            <p className="text-[11px] text-slate-400 leading-none">
                              {(deptNode?.subs || []).length} category{(deptNode?.subs || []).length !== 1 ? "s" : ""}
                            </p>
                        </div>
                      </div>

                      {activeCat ? (
                        <div className="flex-1 overflow-y-auto pr-2">
                          <div className="flex items-center gap-2 mb-3">
                            <button
                              type="button"
                              onClick={() => setOpenCat(null)}
                              className="flex items-center gap-1.5 text-xs font-medium text-[#1668DC] hover:text-[#FF6B00] transition-colors"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                              <span>Back to {deptNode?.name}</span>
                            </button>
                          </div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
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
                          </div>
                          {(subNode?.items?.length ?? 0) === 0 && (
                            <div className="py-8 text-center">
                              <p className="text-sm text-slate-400">No items in this category yet.</p>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="grid gap-3 lg:grid-cols-3">
                          {(deptNode?.subs || []).map((s) => {
                            const active = activeCat === s.slug
                            const borderCls = active
                              ? ` border-[${activeColor}] bg-[${menuBg}]/10`
                              : " border-transparent bg-[#F8FAFC]/25 hover:bg-[#FFF1F2] hover:border-[#FF3B30]/60"
                            return (
                              <div
                                key={s.slug}
                                onMouseEnter={() => enterCat(s.slug)}
                                onMouseLeave={leaveCat}
                                onClick={() => selectCat(s.slug)}
                                className={"rounded-xl border p-3 transition-all duration-150 group" + borderCls}
                              >
                                <Link
                                  href={`/marketplace/category/${s.slug}`}
                                  onClick={navigateAway}
                                  className="block mb-1.5 text-sm font-bold text-[#111827] hover:text-[#FF3B30] leading-none transition-colors"
                                >
                                  {s.name}
                                </Link>
                                <div className="flex flex-wrap gap-1">
                                  {s.items.map((it) => (
                                    <Link
                                      key={it.slug}
                                      href={`/marketplace/category/${deptNode?.slug ?? ""}/${s.slug}#leaf-${it.slug}`}
                                      onClick={navigateAway}
                                      className="inline-block rounded border border-transparent px-2 py-1 text-[11px] text-[#111827] font-medium whitespace-nowrap hover:bg-[#FF3B30]/12 hover:text-[#FF3B30] hover:border-[#FF3B30]/40 transition-all duration-150"
                                    >
                                      {it.name}
                                    </Link>
                                  ))}
                                  {s.items.length === 0 && (
                                    <p className="text-[10px] text-slate-400 italic">No items yet</p>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                          {deptNode?.subs.length === 0 && (
                            <div className="col-span-3 py-8 text-center">
                              <p className="text-sm text-slate-400">No sub-categories yet.</p>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="mt-6 relative rounded-xl overflow-hidden h-44 flex items-center justify-center group border border-[#E2E8F0] bg-[#F8FAFC]">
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
                            <div className="absolute inset-0 bg-gradient-to-t from-[#FF3B30]/85 via-[#E53935]/45 to-transparent flex items-center justify-center">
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
                      <div className="h-36 rounded-xl border-2 border-dashed border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-center mb-4">
                        <span className="text-sm text-slate-400">Browse departments</span>
                      </div>
                      <p className="text-xs text-slate-400 uppercase tracking-wider">Select a department above</p>
                    </div>
                  )}
                </div>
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
