"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronRight, ShoppingBag } from "lucide-react"
import { marketImage } from "@/lib/marketplace-images"
import { rotationBucket } from "@/lib/marketplace-rotation"

export interface CollectionItem {
  name: string
  slug: string
  href: string
  /** Multiple real product photos for this department — auto-rotates so
   *  visitors see a different cover each visit and within a visit. */
  images?: string[]
  /** Primary cover (first image) for static fallbacks. */
  image?: string
  subs?: Array<{ name: string; slug: string }>
  sideBanner?: string
  sideLink?: string
}

// "Shop By Collections" — one tile per live-tree department. The cover
// routes to the department. Shows 10 categories by default; tapping See
// All reveals all departments. Each tile auto-rotates through its own
// product photos so no category ever looks static or empty.
// Rotates which departments lead the section every 10 minutes via a
// shared time bucket so all visitors see the same 10 during a window.
export function ShopCollections({
  collections,
  seeAllHref = "/marketplace/shop",
}: {
  collections: CollectionItem[]
  seeAllHref?: string
}) {
  const [showAll, setShowAll] = useState(false)

  // Time-based rotation: every 10 minutes the lead category changes so
  // all active categories get their turn at the front of the section.
  const bucket = rotationBucket()

  const ordered = useMemo(() => {
    if (collections.length <= 1) return collections
    const k = bucket % collections.length
    return [...collections.slice(k), ...collections.slice(0, k)]
  }, [collections, bucket])

  if (collections.length === 0) return null
  const visible = showAll ? ordered : ordered.slice(0, 10)

  return (
    <section aria-label="Shop by collections" className="bg-white rounded-2xl p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F59E0B]/10 text-[#F59E0B]">
            <ShoppingBag className="h-3.5 w-3.5" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">Shop By Collections</h2>
            <p className="text-[11px] text-slate-500 font-medium">
              {collections.length} categories · shop by department
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-bold uppercase tracking-wide text-[#B45309] hover:text-[#F59E0B] transition-colors"
        >
          {showAll ? "See Less" : "See All"} <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Grid of square collection cards — 2/3/4/5 per row by breakpoint */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {visible.map((c) => (
          <CollectionTile key={c.slug} item={c} />
        ))}
      </div>

      {/* Mobile: horizontal slide row of collection tiles */}
      <div className="md:hidden overflow-x-auto pb-2 snap-x scroll-smooth" style={{ scrollbarWidth: "none" }}>
        <div className="flex gap-3 min-w-max">
          {visible.map((c) => (
            <CollectionTile key={c.slug} item={c} mobile />
          ))}
        </div>
      </div>
    </section>
  )
}

function CollectionTile({ item, mobile }: { item: CollectionItem; mobile?: boolean }) {
  const [idx, setIdx] = useState(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Never crash on a missing images array (old/foreign CollectionItems).
  const images = (Array.isArray(item.images) ? item.images : []).filter(Boolean)
  const cover = item.image || images[0] || ""

  // Auto-rotate through the department's product photos every 4 seconds.
  useEffect(() => {
    if (images.length <= 1) return
    timerRef.current = setInterval(() => {
      setIdx((i) => (i + 1) % images.length)
    }, 4000)
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [images])

  const cls = mobile ? "shrink-0 w-48 group flex flex-col items-center gap-2" : "min-w-0 group flex flex-col items-start gap-3"
  const imgCls = "h-full w-full object-contain transition-transform duration-500 group-hover:scale-105"
  const tileAspect = mobile ? "aspect-square w-full p-3" : "aspect-[1/1] w-full p-4"

  return (
    <div className={cls}>
      <div className="min-w-0">
        <Link
          href={item.href}
          aria-label={`View ${item.name} collection`}
          className="block min-w-0"
        >
          <span className={`block relative ${tileAspect} overflow-hidden rounded-xl bg-[#F1F5F9] p-4 transition-all duration-300 group-hover:bg-[#E8EEF4] group-hover:-translate-y-1 group-hover:shadow-md`}>
            {images.length > 0 ? (
              <span className="relative block h-full w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={marketImage(images[idx])} alt="" loading="lazy" decoding="async" className={imgCls} />
              </span>
            ) : (
              <div className="h-full w-full flex items-center justify-center rounded-xl" style={{ background: "linear-gradient(135deg,#0F172A,#334155)" }}>
                <span className="text-2xl font-extrabold text-white/90">{(item.name || "?").charAt(0)}</span>
              </div>
            )}
            {images.length > 1 && (
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex gap-1">
                {images.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setIdx(i)}
                    aria-label={`Image ${i + 1}`}
                    className={`h-1.5 w-1.5 rounded-full transition-colors ${i === idx ? "bg-[#0F172A]" : "bg-white/60"}`}
                  />
                ))}
              </div>
            )}
            <span className="absolute bottom-3 right-3 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#0F172A] shadow-md opacity-0 group-hover:opacity-100 transition-opacity duration-300">
              <ShoppingBag className="h-4 w-4" />
            </span>
          </span>
        </Link>
        <div className="mt-2 flex justify-center">
          <Link
            href={item.href}
            title={item.name}
            className="max-w-full line-clamp-2 text-center text-[13px] font-medium text-slate-700 transition-colors hover:text-[#B45309]"
          >
            {item.name}
          </Link>
        </div>
      </div>
    </div>
  )
}
