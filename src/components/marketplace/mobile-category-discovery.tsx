"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { ShoppingBag, Truck } from "lucide-react"
import { MARKET_DEPARTMENTS } from "@/lib/marketplace-categories"
import { marketImage } from "@/lib/marketplace-images"
import { cn } from "@/lib/utils"

interface MobileCategoryDiscoveryProps {
  /** Category slug (department OR subcategory) -> real product cover URL. */
  covers?: Map<string, string>
}

/**
 * Mobile-only "All Your Essentials in One Place" category grid (the Jumia
 * home layout): a 4-column grid of circular category tiles with labels,
 * plus "Shop All" and "Send Package" shortcuts. Real product photos only -
 * a tile without a photo shows a navy letter chip, never stock imagery.
 * Missing covers are filled from the batched category-covers endpoint in
 * one request (not a per-tile fan-out).
 */
export function MobileCategoryDiscovery({
  className,
  covers,
}: { className?: string } & MobileCategoryDiscoveryProps) {
  const [extra, setExtra] = useState<Map<string, string>>(new Map())
  const attemptedRef = useRef(false)

  const tiles = useMemo((): Array<{ name: string; href: string; image: string; letter: string; special?: "catalog" | "truck" }> => {
    const depts = MARKET_DEPARTMENTS.map((d) => ({
      name: d.name,
      href: `/marketplace/category/${d.slug}`,
      image: covers?.get(d.slug) || extra.get(d.slug) || "",
      letter: d.name.charAt(0),
    }))
    return [
      { name: "Shop All", href: "/marketplace/shop", image: "", letter: "", special: "catalog" as const },
      ...depts.slice(0, 13),
      { name: "Send Package", href: "/marketplace/track", image: "", letter: "", special: "truck" as const },
    ]
  }, [covers, extra])

  // Fill any tile still missing artwork with ONE batched request.
  useEffect(() => {
    if (attemptedRef.current) return
    const missing = tiles.filter((t) => !t.image && !t.special).map((t) => t.href.split("/").pop() || "")
    if (missing.length === 0) return
    attemptedRef.current = true
    let alive = true
    const load = async () => {
      try {
        const res = await fetch(`/api/marketplace/category-covers?slugs=${encodeURIComponent(missing.join(","))}`, {
          cache: "no-store",
        })
        const data = await res.json().catch(() => null)
        const map: Record<string, string[]> = data?.covers && typeof data.covers === "object" ? data.covers : {}
        if (!alive) return
        setExtra((prev) => {
          const next = new Map(prev)
          for (const slug of missing) {
            const img = map[slug]?.[0]
            if (img && !next.has(slug)) next.set(slug, img)
          }
          return next
        })
      } catch {
        // letter chips stay
      }
    }
    void load()
    return () => {
      alive = false
    }
  }, [tiles])

  return (
    <section className={cn("bg-white rounded-2xl px-3 pt-4 pb-5 mb-4 shadow-sm", className)}>
      <h2 className="text-[17px] font-extrabold text-[#0F172A] mb-3.5 px-1">
        All Your Essentials in One Place
      </h2>
      <div className="grid grid-cols-4 gap-x-2 gap-y-4">
        {tiles.map((t) => (
          <Link
            key={t.name}
            href={t.href}
            className="flex flex-col items-center gap-1.5 min-w-0"
          >
            <div className="relative w-full aspect-square overflow-hidden rounded-full">
              {t.special === "catalog" ? (
                <span
                  className="flex h-full w-full items-center justify-center text-white"
                  style={{ background: "linear-gradient(135deg,#111827,#1F2937)" }}
                  aria-hidden
                >
                  <ShoppingBag className="h-7 w-7" />
                </span>
              ) : t.special === "truck" ? (
                <span
                  className="flex h-full w-full items-center justify-center text-white"
                  style={{ background: "linear-gradient(135deg,#FF8A00,#FF6B00)" }}
                  aria-hidden
                >
                  <Truck className="h-7 w-7" />
                </span>
              ) : t.image ? (
                <>
                  <span
                    className="absolute inset-0 flex items-center justify-center text-white text-xl font-extrabold"
                    style={{ background: "linear-gradient(135deg,#0F172A,#334155)" }}
                    aria-hidden
                  >
                    {t.letter}
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={marketImage(t.image)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="relative h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = "none"
                    }}
                  />
                </>
              ) : (
                <span
                  className="flex h-full w-full items-center justify-center text-white text-xl font-extrabold"
                  style={{ background: "linear-gradient(135deg,#0F172A,#334155)" }}
                  aria-hidden
                >
                  {t.letter}
                </span>
              )}
            </div>
            <span className="text-[10.5px] leading-tight font-medium text-[#0F172A] text-center line-clamp-2">
              {t.name}
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}
