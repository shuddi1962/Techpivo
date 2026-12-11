"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { ShoppingBag } from "lucide-react"
import { MARKET_DEPARTMENTS } from "@/lib/marketplace-categories"
import { marketImage } from "@/lib/marketplace-images"
import { cn } from "@/lib/utils"

interface MobileCategoryDiscoveryProps {
  /** Category slug (department OR subcategory) -> one or more real product
   *  cover URLs. With several covers the tile ROTATES its photo so the grid
   *  never shows the same picture set twice in a row. */
  covers?: Map<string, string | string[]>
}

/** Departments deliberately dropped from the essentials grid (kept in the
 *  mega menu + category pages) so the grid stays a clean 3 x 4 block. */
const HIDDEN_ESSENTIAL_SLUGS = new Set(["baby-kids", "automobiles-motorcycles"])

/** Photo rotation cadence (ms) - every visit starts at a different offset. */
const ROTATE_MS = 15000

function toList(v: string | string[] | undefined): string[] {
  if (!v) return []
  return (Array.isArray(v) ? v : [v]).filter((s) => typeof s === "string" && s.length > 0)
}

/**
 * Mobile-only "All Your Essentials in One Place" category grid (the Jumia
 * home layout): a 4-column grid of circular category tiles with labels and
 * a refined "Shop All" tile. Real product photos only - a tile without a
 * photo falls back to a navy letter chip (revealed only if the photo fails,
 * so shoppers never see letter chips while images are still loading).
 * Missing covers are filled from the batched category-covers endpoint in
 * one request (not a per-tile fan-out). Tiles ROTATE their photos (per-visit
 * offset + a 15s timer) so repeat visits never show the same images.
 */
export function MobileCategoryDiscovery({
  className,
  covers,
}: { className?: string } & MobileCategoryDiscoveryProps) {
  const [extra, setExtra] = useState<Map<string, string[]>>(new Map())
  const attemptedRef = useRef(false)
  // Rotation: every visit starts at a different offset AND the offset ticks
  // while the shopper stays on the page.
  const [rot, setRot] = useState(() => Math.floor(Date.now() / ROTATE_MS))
  useEffect(() => {
    const t = setInterval(() => setRot(Math.floor(Date.now() / ROTATE_MS)), ROTATE_MS)
    return () => clearInterval(t)
  }, [])

  const tiles = useMemo((): Array<{ name: string; href: string; images: string[]; letter: string; special?: "catalog" }> => {
    const depts = MARKET_DEPARTMENTS.filter((d) => !HIDDEN_ESSENTIAL_SLUGS.has(d.slug)).map((d) => {
      const imgs = [...toList(covers?.get(d.slug)), ...toList(extra.get(d.slug))]
      return {
        name: d.name,
        href: `/marketplace/category/${d.slug}`,
        images: [...new Set(imgs)].slice(0, 4),
        letter: d.name.charAt(0),
      }
    })
    return [
      { name: "Shop All", href: "/marketplace/shop", images: [], letter: "", special: "catalog" as const },
      // 11 departments + Shop All = 12 tiles = 3 full rows of 4.
      ...depts.slice(0, 11),
    ]
  }, [covers, extra])

  // Fill any tile still missing artwork with ONE batched request.
  useEffect(() => {
    if (attemptedRef.current) return
    const missing = tiles.filter((t) => t.images.length === 0 && !t.special).map((t) => t.href.split("/").pop() || "")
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
            const imgs = (map[slug] || []).filter((s) => typeof s === "string" && s)
            if (imgs.length > 0 && !next.has(slug)) next.set(slug, imgs.slice(0, 4))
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
      <h2 className="text-[17px] font-semibold text-[#0F172A] mb-3.5 px-1">
        All Your Essentials in One Place
      </h2>
      <div className="grid grid-cols-4 gap-x-2 gap-y-4">
        {tiles.map((t, i) => {
          // Deterministic rotation: different photo every tick, staggered
          // per tile so the grid never flips all at once.
          const image = t.images.length > 0 ? t.images[(rot + i) % t.images.length] : ""
          return (
            <Link
              key={t.name}
              href={t.href}
              className="flex flex-col items-center gap-1.5 min-w-0"
            >
              {t.special === "catalog" ? (
                <ShopAllTile />
              ) : (
                <CategoryTile image={image} letter={t.letter} priority={i < 5} />
              )}
              <span className="text-[10.5px] leading-tight font-medium text-[#0F172A] text-center line-clamp-2">
                {t.name}
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

/** Refined "Shop All" shortcut: soft navy card with an orange brand ring. */
function ShopAllTile() {
  return (
    <span
      className="relative flex h-full w-full aspect-square items-center justify-center rounded-full text-white shadow-sm ring-2 ring-[#FF6B00]/25"
      style={{ background: "linear-gradient(150deg,#14213D 0%,#0F172A 55%,#1E293B 100%)" }}
      aria-hidden
    >
      <span className="absolute inset-[3px] rounded-full border border-white/10" />
      <ShoppingBag className="h-6 w-6" strokeWidth={2} />
    </span>
  )
}

/** Circular category tile: photo first, letter chip only if the photo fails. */
function CategoryTile({ image, letter, priority }: { image: string; letter: string; priority?: boolean }) {
  const [failed, setFailed] = useState(false)
  // A fresh photo means the old failure is irrelevant (rotate past a broken
  // cover instead of sticking to the letter chip).
  useEffect(() => {
    setFailed(false)
  }, [image])
  return (
    <span className="relative block w-full aspect-square overflow-hidden rounded-full bg-[#EDF1F6]">
      {image && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={image}
          src={marketImage(image)}
          alt=""
          loading="eager"
          decoding="async"
          {...(priority ? { fetchpriority: "high" as const } : {})}
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span
          className="flex h-full w-full items-center justify-center text-white text-xl font-semibold"
          style={{ background: "linear-gradient(135deg,#0F172A,#334155)" }}
          aria-hidden
        >
          {letter}
        </span>
      )}
    </span>
  )
}
