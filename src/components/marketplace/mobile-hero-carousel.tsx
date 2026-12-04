"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { marketImage } from "@/lib/marketplace-images"
import { cn } from "@/lib/utils"
import {
  parseMobileBanners,
  type MobileBanner,
  type MobileBannerSettings,
} from "@/lib/marketplace-mobile-banners"

/**
 * Mobile-only hero carousel - landscape promotional banners.
 *
 * Reads the admin "Mobile homepage banners" settings (site_settings key
 * marketplace_mobile_banners - Admin > Marketplace > Banners > section 7):
 * upload many, set order, enable/disable, add a destination link. Falls
 * back to the desktop hero image when no mobile banner is uploaded.
 *
 * - 2:1 landscape aspect ratio (admin recommends 1080 x 450)
 * - Horizontal scroll-snap swipe carousel
 * - Auto-rotation with pagination dots
 * - Clickable banner destinations
 * - Hidden on desktop/tablet (md+)
 */
export function MobileHeroCarousel({
  className,
  fallbackImage,
}: {
  className?: string
  fallbackImage?: string
}) {
  const [settings, setSettings] = useState<MobileBannerSettings | null>(null)

  // Live admin settings: load on mount + refresh on focus so banner edits
  // in Admin reflect on the mobile homepage without a reload.
  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const { createClient } = await import("@/lib/supabase/client")
        const supabase = createClient()
        const { data } = await supabase
          .from("site_settings")
          .select("value")
          .eq("key", "marketplace_mobile_banners")
          .maybeSingle()
        if (!alive) return
        setSettings(parseMobileBanners((data as { value?: unknown } | null)?.value))
      } catch {
        // keep defaults - fallback image still renders
      }
    }
    void load()
    const onFocus = () => void load()
    window.addEventListener("focus", onFocus)
    return () => {
      alive = false
      window.removeEventListener("focus", onFocus)
    }
  }, [])

  // Normalise slides: enabled mobile banners in admin order; fallback to
  // the desktop hero image when nothing is uploaded.
  const slides = useMemo<MobileBanner[]>(() => {
    const list = (settings?.banners || [])
      .filter((b) => b.enabled !== false && b.image.trim())
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    if (list.length > 0) return list
    const cover = (fallbackImage || "").trim()
    return cover ? [{ id: "fallback", name: "Hero", image: cover, link: "", enabled: true, order: 0 }] : []
  }, [settings, fallbackImage])

  const [index, setIndex] = useState(0)
  const [active, setActive] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const slideWidth = useMemo(() => {
    if (!containerRef.current) return 0
    return containerRef.current.clientWidth
  }, [])

  // Auto-rotate every 5 seconds.
  useEffect(() => {
    if (slides.length <= 1) return
    intervalRef.current = setInterval(() => {
      setIndex((i) => (i + 1) % slides.length)
    }, 5000)
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [slides.length])

  // Snap to nearest slide on scroll end.
  const onScrollEnd = useCallback(() => {
    const el = containerRef.current
    if (!el || slideWidth <= 0) return
    const next = Math.round(el.scrollLeft / slideWidth)
    setIndex(Math.max(0, Math.min(slides.length - 1, next)))
    setActive(Math.max(0, Math.min(slides.length - 1, next)))
  }, [slideWidth, slides.length])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onScroll = () => {
      const el2 = containerRef.current
      if (!el2) return
      setActive(Math.max(0, Math.min(slides.length - 1, Math.round(el2.scrollLeft / slideWidth))))
    }
    el.addEventListener("scrollend", onScrollEnd)
    el.addEventListener("scroll", onScroll)
    return () => {
      el.removeEventListener("scrollend", onScrollEnd)
      el.removeEventListener("scroll", onScroll)
    }
  }, [onScrollEnd, slideWidth, slides.length])

  const goTo = (i: number) => {
    setIndex(i)
    setActive(i)
    const el = containerRef.current
    if (!el) return
    const left = i * slideWidth
    el.scrollTo({ left, behavior: "smooth" })
  }

  if (slides.length === 0) return null

  return (
    <section className={cn("w-full mb-4", className)}>
      <div className="relative w-full overflow-hidden rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
        <div
          ref={containerRef}
          className="flex w-full snap-x scroll-smooth no-scrollbar"
          style={{ scrollbarWidth: "none" }}
        >
          {slides.map((s, i) => {
            const href = s.link ? cleanLink(s.link) : ""
            const image = marketImage(s.image)
            return (
              <div
                key={`mobile-hero-${s.id}-${i}`}
                className="flex-shrink-0 w-full min-w-[100%]"
              >
                {href ? (
                  <Link
                    href={href}
                    aria-label={s.name || `Banner ${i + 1}`}
                    className="block"
                  >
                    <div className="relative aspect-[12/5] w-full overflow-hidden rounded-2xl bg-slate-100 group">
                      <img
                        src={image}
                        alt={s.name || ""}
                        loading={i === 0 ? "eager" : "lazy"}
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <span className="absolute inset-0 bg-black/10 group-hover:bg-black/5 transition-colors" />
                    </div>
                  </Link>
                ) : (
                  <div className="relative aspect-[12/5] w-full overflow-hidden rounded-2xl bg-slate-100">
                    <img
                      src={image}
                      alt={s.name || ""}
                      loading={i === 0 ? "eager" : "lazy"}
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-0 bg-black/5" />
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Pagination dots - only when more than one slide */}
        {slides.length > 1 && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex gap-1.5">
            {slides.map((s, i) => (
              <button
                key={`dot-${s.id}-${i}`}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Slide ${i + 1}`}
                aria-current={i === active ? "true" : undefined}
                className={`w-2 h-2 rounded-full transition-all ${
                  i === active
                    ? "bg-[#FF6B00] shadow-[0_0_0_4px_rgba(255,107,0,0.3)]"
                    : "bg-white/60 hover:bg-white/80"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

/** Allow in-store paths, anchors, and https links - drop anything unsafe. */
function cleanLink(v: string): string {
  const t = v.trim()
  if (!t || /\s/.test(t)) return ""
  if (t === "/" || t.startsWith("#")) return t
  if (t.startsWith("/") && !t.startsWith("//")) return t
  if (/^https?:\/\//i.test(t)) return t
  return ""
}
