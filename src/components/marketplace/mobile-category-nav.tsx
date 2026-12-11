"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { LayoutGrid } from "lucide-react"
import { useMarketplaceTree } from "@/components/marketplace/market-category-store"
import type { MarketDepartment, MarketSub } from "@/lib/marketplace-categories"
import { marketImage } from "@/lib/marketplace-images"
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock"

interface MobileCategoryNavProps {
  onClose: () => void
}

const DEFAULT_ROTATION_INTERVAL_MS = 600_000 // 10 minutes

// Module-level covers cache: the drawer's panels must paint real photos the
// instant it opens. The header PREFETCHES the batched covers on mount (the
// endpoint is edge-cached), and the drawer seeds from this cache before its
// own fetch lands - no more letter-chip/text-first tiles and no slow panes.
let coversCache: { at: number; data: Record<string, string[]> } | null = null
const COVERS_TTL_MS = 5 * 60_000

export function prefetchCategoryCovers(slugs: string[]): void {
  const list = [...new Set(slugs.filter(Boolean))].slice(0, 300)
  if (list.length === 0) return
  if (coversCache && Date.now() - coversCache.at < COVERS_TTL_MS) return
  void fetch(`/api/marketplace/category-covers?slugs=${encodeURIComponent(list.join(","))}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const covers = (data?.covers && typeof data.covers === "object" ? data.covers : {}) as Record<string, string[]>
      coversCache = { at: Date.now(), data: covers }
    })
    .catch(() => undefined)
}

/** Photo-first tile: the letter chip appears ONLY if the photo fails, so
 *  shoppers never see letter chips while images are still loading. */
function TileImg({
  src,
  letter,
  className = "",
  imgClassName = "",
  letterClassName = "text-xl font-semibold",
}: {
  src?: string | null
  letter: string
  className?: string
  imgClassName?: string
  letterClassName?: string
}) {
  const [failed, setFailed] = useState(false)
  return (
    <div className={`relative overflow-hidden bg-[#EDF1F6] ${className}`}>
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={marketImage(src)}
          alt=""
          loading="eager"
          decoding="async"
          className={`w-full h-full object-cover ${imgClassName}`}
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          className="w-full h-full flex items-center justify-center text-white"
          style={{ background: "linear-gradient(135deg,#0F172A,#334155)" }}
          aria-hidden
        >
          <span className={letterClassName}>{letter}</span>
        </div>
      )}
    </div>
  )
}

/**
 * Mobile-only category navigation — Temu-style split view.
 *
 * Left column: scrollable list of all major categories (departments).
 *   Each department shows a REAL product image from that department,
 *   rotated every 10 minutes. No pixel/placeholder images, no arrows.
 * Right column: scrollable grid of the selected category's subcategories,
 *   each with a REAL product image from that subcategory, rotated every
 *   10 minutes. No fallback to department images — only real product
 *   images are shown.
 *
 * Hidden on desktop/tablet via `md:hidden`.
 */
export function MobileCategoryNav({ onClose }: MobileCategoryNavProps) {
  const departments = useMarketplaceTree()
  useBodyScrollLock(true)
  const [selectedDept, setSelectedDept] = useState<MarketDepartment | null>(
    null
  )
  // deptSlug -> image URLs (real products only)
  const [deptImages, setDeptImages] = useState<Map<string, string[]>>(
    new Map()
  )
  // deptSlug -> current rotation index
  const [deptRotation, setDeptRotation] = useState<Map<string, number>>(
    new Map()
  )
  // subSlug -> image URLs (real products only) — ALL departments pre-loaded
  const [subImages, setSubImages] = useState<Map<string, string[]>>(
    new Map()
  )
  // subSlug -> current rotation index
  const [subRotation, setSubRotation] = useState<Map<string, number>>(
    new Map()
  )
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const intervalRef2 = useRef<ReturnType<typeof setInterval> | null>(null)
  const mountedRef = useRef(false)

  const intervalMs = DEFAULT_ROTATION_INTERVAL_MS

  // Open with the FIRST department already selected so the right pane
  // shows real subcategories immediately (no "Select a category" empty
  // state on load).
  useEffect(() => {
    if (!selectedDept && departments.length > 0) {
      setSelectedDept(departments[0])
    }
  }, [departments, selectedDept])

  // ---- Load ALL department + subcategory images in ONE batched request ----
  // (the old per-slug fan-out was ~95 parallel requests and tiles stayed
  // empty on phones; one call fills every map instantly.)
  useEffect(() => {
    if (departments.length === 0) return
    const deptSlugs = departments.map((d) => d.slug)
    const subSlugs = departments.flatMap((d) => (d.subs || []).map((s) => s.slug))
    const all = [...deptSlugs, ...subSlugs]
    if (all.length === 0) return

    const applyCovers = (covers: Record<string, string[]>) => {
      const deptImgs = new Map<string, string[]>()
      const deptIdx = new Map<string, number>()
      const subImgs = new Map<string, string[]>()
      const subIdx = new Map<string, number>()
      for (const slug of deptSlugs) {
        const imgs = covers[slug]
        if (Array.isArray(imgs) && imgs.length > 0) {
          deptImgs.set(slug, imgs)
          deptIdx.set(slug, 0)
        }
      }
      for (const slug of subSlugs) {
        const imgs = covers[slug]
        if (Array.isArray(imgs) && imgs.length > 0) {
          subImgs.set(slug, imgs)
          subIdx.set(slug, 0)
        }
      }
      setDeptImages(deptImgs)
      setDeptRotation(deptIdx)
      setSubImages(subImgs)
      setSubRotation(subIdx)
    }

    // 1. Instant paint from the prefetched cache (header warms it on mount).
    if (coversCache && Date.now() - coversCache.at < COVERS_TTL_MS) {
      applyCovers(coversCache.data)
      return
    }

    // 2. Fetch (browser/edge cache friendly - never no-store, that bypassed
    //    the edge-cached covers and made both panes load slowly).
    let alive = true
    const load = async () => {
      try {
        const res = await fetch(`/api/marketplace/category-covers?slugs=${encodeURIComponent(all.join(","))}`)
        const data = await res.json().catch(() => null)
        const covers: Record<string, string[]> = data?.covers && typeof data.covers === "object" ? data.covers : {}
        if (!alive) return
        coversCache = { at: Date.now(), data: covers }
        applyCovers(covers)
      } catch {
        // tiles fall back to letter chips
      }
    }
    void load()
    return () => {
      alive = false
    }
  }, [departments])

  // ---- Auto-rotate department images every intervalMs ----
  useEffect(() => {
    if (!mountedRef.current || deptImages.size === 0) return

    intervalRef.current = setInterval(() => {
      setDeptRotation((prev) => {
        const next = new Map(prev)
        let changed = false
        for (const [deptSlug, imgs] of deptImages) {
          if (imgs.length <= 1) continue
          const cur = next.get(deptSlug) ?? 0
          next.set(deptSlug, (cur + 1) % imgs.length)
          changed = true
        }
        return changed ? next : prev
      })
    }, intervalMs)

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [deptImages, intervalMs])

  // ---- Auto-rotate subcategory images every intervalMs ----
  useEffect(() => {
    if (!mountedRef.current || subImages.size === 0) return

    intervalRef2.current = setInterval(() => {
      setSubRotation((prev) => {
        const next = new Map(prev)
        let changed = false
        for (const [subSlug, imgs] of subImages) {
          if (imgs.length <= 1) continue
          const cur = next.get(subSlug) ?? 0
          next.set(subSlug, (cur + 1) % imgs.length)
          changed = true
        }
        return changed ? next : prev
      })
    }, intervalMs)

    return () => {
      if (intervalRef2.current) clearInterval(intervalRef2.current)
    }
  }, [subImages, intervalMs])

  // Pause rotation when hidden.
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (intervalRef.current) clearInterval(intervalRef.current)
      if (intervalRef2.current) clearInterval(intervalRef2.current)
    }
  }, [])

  const subsForDept = useMemo(() => {
    if (!selectedDept) return []
    return selectedDept.subs
  }, [selectedDept])

  // Current subcategory images (rotated).
  const activeSubImages = useMemo(() => {
    const map = new Map<string, string>()
    for (const sub of subsForDept) {
      const imgs = subImages.get(sub.slug)
      const idx = subRotation.get(sub.slug) ?? 0
      if (!imgs || imgs.length === 0) {
        if (sub.image) map.set(sub.slug, sub.image)
        continue
      }
      map.set(sub.slug, imgs[Math.max(0, Math.min(idx, imgs.length - 1))])
    }
    return map
  }, [subsForDept, subImages, subRotation])

  const deptList = useMemo(() => departments, [departments])

  return (
    <div className="fixed inset-0 z-[70] bg-white flex flex-col md:hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0] bg-white shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close categories"
          className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#F8FAFC] text-[#0F172A]"
        >
          <LayoutGrid className="h-5 w-5" />
        </button>
        <h2 className="text-lg font-bold text-[#0F172A]">Categories</h2>
        <div className="w-9 h-9" />
      </div>

      <div className="flex-1 overflow-hidden flex">
        {/* LEFT: Main categories sidebar — real product images per dept */}
        <div className="w-[115px] border-r border-[#E2E8F0] bg-[#F8FAFC] overflow-y-auto overscroll-contain shrink-0">
          <div className="py-2">
            {deptList.map((dept) => {
              const isActive = selectedDept?.slug === dept.slug
              const imgs = deptImages.get(dept.slug)
              const deptIdx = deptRotation.get(dept.slug) ?? 0
              const currentImg =
                imgs && imgs.length > 0
                  ? imgs[Math.max(0, Math.min(deptIdx, imgs.length - 1))]
                  : dept.image || dept.banner_image
              return (
                <button
                  key={dept.slug}
                  type="button"
                  onClick={() => setSelectedDept(dept)}
                  aria-pressed={isActive}
                  className={`flex flex-col items-center gap-1 px-2 py-2.5 transition-colors ${
                    isActive
                      ? "bg-[#FFF1F2] text-[#FF6B00]"
                      : "text-slate-700 hover:bg-[#F1F5F9]"
                  }`}
                >
                  <TileImg
                    src={currentImg}
                    letter={dept.name.charAt(0)}
                    className="w-9 h-9 shrink-0 rounded-full border border-[#E2E8F0]"
                    letterClassName="text-[11px] font-semibold"
                  />
                  <span className={`truncate text-[10px] leading-tight text-center ${
                    isActive ? "font-semibold" : "font-medium"
                  }`}>
                    {dept.name}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* RIGHT: Subcategories grid — real product images only */}
        <div className="flex-1 overflow-y-auto overscroll-contain bg-white">
          {selectedDept ? (
            <div className="px-3 py-3">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#0F172A]">
                  {selectedDept.name}
                </h3>
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs font-medium text-[#FF6B00] hover:text-[#e86000]"
                >
                  Shop all
                </button>
              </div>
              {subsForDept.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <div className="w-12 h-12 rounded-full bg-[#F1F5F9] flex items-center justify-center mx-auto mb-3">
                    <LayoutGrid className="h-6 w-6 text-slate-400" />
                  </div>
                  <h3 className="text-base font-bold text-[#0F172A]">
                    No subcategories
                  </h3>
                  <p className="text-sm text-slate-500 mt-1">
                    No subcategories found for {selectedDept.name}.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  {subsForDept.map((sub) => {
                    const img = activeSubImages.get(sub.slug)
                    const hasRotating =
                      (subImages.get(sub.slug)?.length ?? 0) > 1
                    // Real photo of THIS subcategory only — a tile never
                    // borrows another category's image (it would show a
                    // product in a place it does not belong).
                    return (
                      <Link
                        key={sub.slug}
                        href={`/marketplace/category/${selectedDept.slug}/${sub.slug}`}
                        className="flex flex-col items-center gap-1.5"
                      >
                        <TileImg
                          src={img}
                          letter={sub.name.charAt(0)}
                          className={`w-full aspect-square rounded-xl border border-[#E2E8F0] ${hasRotating ? "opacity-95" : ""}`}
                          imgClassName="transition-transform duration-500 hover:scale-105"
                        />
                        <span className="text-[11px] font-medium text-[#0F172A] leading-tight text-center line-clamp-2">
                          {sub.name}
                        </span>
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="px-6 py-12 text-center">
              <div className="w-12 h-12 rounded-full bg-[#F1F5F9] flex items-center justify-center mx-auto mb-3">
                <LayoutGrid className="h-6 w-6 text-slate-400" />
              </div>
              <h3 className="text-base font-bold text-[#0F172A]">
                Select a category
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                Tap a category on the left to browse its subcategories.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
