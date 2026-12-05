"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { MARKET_DEPARTMENTS } from "@/lib/marketplace-categories"
import { marketImage } from "@/lib/marketplace-images"
import { cn } from "@/lib/utils"

interface MobileCategoryDiscoveryProps {
  /** Category slug (department OR subcategory) -> real product cover URL. */
  covers?: Map<string, string>
}

/**
 * Mobile-only category browser - the Temu-style two-pane browse screen:
 * a vertical department rail on the left and a "Shop by category" circle
 * grid on the right showing the selected department's subcategories (or
 * every department under "Featured"). Real product photos only - a tile
 * without a photo shows a letter chip, never stock imagery.
 */
export function MobileCategoryDiscovery({
  className,
  covers,
}: { className?: string } & MobileCategoryDiscoveryProps) {
  const [active, setActive] = useState<string>("__featured__")

  const deptTiles = useMemo(
    () =>
      MARKET_DEPARTMENTS.map((d) => ({
        name: d.name,
        slug: d.slug,
        href: `/marketplace/category/${d.slug}`,
        image: covers?.get(d.slug) || "",
      })),
    [covers]
  )

  const activeDept = MARKET_DEPARTMENTS.find((d) => d.slug === active)
  const subTiles = useMemo(() => {
    if (!activeDept) return []
    return (activeDept.subs || []).map((s) => ({
      name: s.name,
      slug: s.slug,
      href: `/marketplace/category/${s.slug}`,
      image: covers?.get(s.slug) || covers?.get(activeDept.slug) || "",
    }))
  }, [activeDept, covers])

  const tiles = activeDept ? subTiles : deptTiles
  const heading = activeDept ? activeDept.name : "Shop by category"

  return (
    <section className={cn("bg-white mb-4 overflow-hidden", className)}>
      <div className="flex min-h-[420px]">
        {/* Left rail - departments (Featured + every department) */}
        <div className="w-[112px] shrink-0 border-r border-[#E2E8F0] bg-[#F8FAFC] overflow-y-auto max-h-[520px]">
          <button
            type="button"
            onClick={() => setActive("__featured__")}
            className={cn(
              "w-full px-3 py-3 text-left text-[12px] leading-tight transition-colors border-l-[3px]",
              active === "__featured__"
                ? "border-l-[#FF6B00] bg-white font-bold text-[#0F172A]"
                : "border-l-transparent font-medium text-slate-600"
            )}
          >
            Featured
          </button>
          {MARKET_DEPARTMENTS.map((d) => (
            <button
              key={d.slug}
              type="button"
              onClick={() => setActive(d.slug)}
              className={cn(
                "w-full px-3 py-3 text-left text-[12px] leading-tight transition-colors border-l-[3px]",
                active === d.slug
                  ? "border-l-[#FF6B00] bg-white font-bold text-[#0F172A]"
                  : "border-l-transparent font-medium text-slate-600"
              )}
            >
              {d.name}
            </button>
          ))}
        </div>

        {/* Right content - circular category tiles */}
        <div className="flex-1 min-w-0 px-3 py-4">
          <h2 className="text-[15px] font-bold text-[#0F172A] mb-3 px-1">{heading}</h2>
          <div className="grid grid-cols-3 gap-2.5">
            {tiles.map((c) => (
              <Link
                key={c.slug}
                href={c.href}
                aria-label={`Shop ${c.name}`}
                className="flex flex-col items-center gap-1.5"
              >
                <span className="relative block w-16 h-16 shrink-0 overflow-hidden rounded-full bg-[#F1F5F9] border border-[#E2E8F0] shadow-sm">
                  {c.image ? (
                    <img
                      src={marketImage(c.image)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-300">
                      <span className="text-xs font-medium">{c.name.charAt(0)}</span>
                    </div>
                  )}
                </span>
                <span className="text-[11px] font-medium text-[#0F172A] leading-tight text-center line-clamp-2 max-w-[80px]">
                  {c.name}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
