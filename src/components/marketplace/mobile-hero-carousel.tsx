"use client"

import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"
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
 * Honours every transition setting: intervalSec, durationMs, effect
 * ("slide" | "fade"), showArrows, showDots, pauseOnInteraction, autoplay.
 * Hidden on desktop/tablet (md+).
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

  const transition = settings?.transition
  const autoplay = transition?.autoplay !== false
  const intervalMs = Math.max(1000, Number(transition?.intervalSec ?? 5) * 1000)
  const durationMs = Math.max(200, Number(transition?.durationMs ?? 400))
  const effect: "slide" | "fade" = (transition?.effect === "fade" ? "fade" : "slide")
  const showArrows = transition?.showArrows !== false
  const showDots = transition?.showDots !== false
  const pauseOnInteraction = transition?.pauseOnInteraction !== false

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

  // Aspect ratio from upload config (default 2.4:1 = 1080 x 450).
  const aspectRatio = settings?.upload?.aspectRatio ?? 2.4
  const aspectClass = `aspect-[${aspectRatio.toFixed(2)}/1]`

  const [index, setIndex] = useState(0)
  const [active, setActive] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const userInteractingRef = useRef(false)

  // Live slide width - read from the DOM at call time (never stale).
  const slideWidth = useCallback(() => {
    const el = containerRef.current
    return el ? el.clientWidth : 0
  }, [])

  // Snap to nearest slide on scroll end.
  const onScrollEnd = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    const w = el.clientWidth
    if (w <= 0) return
    const next = Math.round(el.scrollLeft / w)
    const clamped = Math.max(0, Math.min(slides.length - 1, next))
    setIndex(clamped)
    setActive(clamped)
  }, [slides.length])

  // Scroll listener updating the active dot index.
  const onScroll = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    const w = el.clientWidth
    if (w <= 0) return
    setActive(Math.max(0, Math.min(slides.length - 1, Math.round(el.scrollLeft / w))))
  }, [slides.length])

  // Scroll to a specific slide index.
  const goTo = useCallback(
    (i: number) => {
      const clamped = Math.max(0, Math.min(slides.length - 1, i))
      setIndex(clamped)
      setActive(clamped)
      const el = containerRef.current
      if (!el || slides.length <= 1) return
      const w = el.clientWidth
      if (w <= 0) return
      el.scrollTo({ left: clamped * w, behavior: "smooth" })
      if (pauseOnInteraction) {
        userInteractingRef.current = true
        if (intervalRef.current) {
          clearInterval(intervalRef.current)
          intervalRef.current = null
        }
        setTimeout(() => {
          userInteractingRef.current = false
          startInterval()
        }, 3000)
      }
    },
    [slides.length, pauseOnInteraction, startInterval],
  )

  const prev = useCallback(() => {
    if (slides.length <= 1) return
    goTo((index + slides.length - 1) % slides.length)
  }, [index, slides.length, goTo])

  const next = useCallback(() => {
    if (slides.length <= 1) return
    goTo((index + 1) % slides.length)
  }, [index, slides.length, goTo])

  const startInterval = useCallback(() => {
    if (!autoplay || slides.length <= 1 || userInteractingRef.current) return
    if (intervalRef.current) clearInterval(intervalRef.current)
    intervalRef.current = setInterval(next, intervalMs)
  }, [autoplay, slides.length, next, intervalMs])

  // Auto-rotate at the configured interval.
  useEffect(() => {
    startInterval()
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [startInterval])

  // Scroll-snap + touch handling.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const handlers = [onScrollEnd, onScroll]
    for (const h of handlers) el.addEventListener(h.name === "onScrollEnd" ? "scrollend" : "scroll", h as EventListener)
    const onResize = () => {
      // Re-snap to the current slide after a resize changes slide width.
      const w = el.clientWidth
      if (w > 0) el.scrollTo({ left: index * w, behavior: "auto" })
    }
    window.addEventListener("resize", onResize)
    return () => {
      for (const h of handlers) el.removeEventListener(h.name === "onScrollEnd" ? "scrollend" : "scroll", h as EventListener)
      window.removeEventListener("resize", onResize)
    }
  }, [onScrollEnd, onScroll, index])

  if (slides.length === 0) return null

  const isFade = effect === "fade"

  return (
    <section className={cn("w-full mb-4", className)}>
      <div className={cn("relative w-full overflow-hidden rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]", isFade && "overflow-visible")}>
        {isFade ? (
          // Fade effect: stacked absolute layers, opacity cross-fade.
          <div
            ref={containerRef}
            className="relative w-full"
            style={{ height: `${100 / aspectRatio}%` }}
          >
            {slides.map((s, i) => {
              const href = s.link ? cleanLink(s.link) : ""
              const image = marketImage(s.image)
              const visible = i === index
              return (
                <div
                  key={`mobile-hero-${s.id}-${i}`}
                  className="absolute inset-0 w-full h-full"
                  style={{
                    opacity: visible ? 1 : 0,
                    zIndex: visible ? 2 : 1,
                    transition: `opacity ${durationMs}ms ease`,
                    pointerEvents: visible ? "auto" : "none",
                  }}
                >
                  {href ? (
                    <Link href={href} aria-label={s.name || `Banner ${i + 1}`} className="block h-full">
                      <div className={`relative w-full h-full overflow-hidden rounded-2xl bg-slate-100 group ${aspectClass}`}>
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
                    <div className={`relative w-full h-full overflow-hidden rounded-2xl bg-slate-100 ${aspectClass}`}>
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
        ) : (
          // Slide effect: horizontal scroll-snap swipe carousel.
          <div
            ref={containerRef}
            className="flex w-full snap-x scroll-smooth no-scrollbar touch-pan-x"
            style={{ scrollbarWidth: "none", touchAction: "pan-x" }}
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
                      <div className={`relative w-full overflow-hidden rounded-2xl bg-slate-100 group ${aspectClass}`}>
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
                    <div className={`relative w-full overflow-hidden rounded-2xl bg-slate-100 ${aspectClass}`}>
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
        )}

        {/* Navigation arrows */}
        {showArrows && slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous banner"
              className="absolute left-2 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/20 text-white flex items-center justify-center hover:bg-black/40 transition-colors backdrop-blur-sm"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next banner"
              className="absolute right-2 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/20 text-white flex items-center justify-center hover:bg-black/40 transition-colors backdrop-blur-sm"
            >
              <ChevronRight size={18} />
            </button>
          </>
        )}

        {/* Pagination dots - only when more than one slide and showDots */}
        {showDots && slides.length > 1 && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex gap-1.5">
            {slides.map((s, i) => (
              <button
                key={`dot-${s.id}-${i}`}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Slide ${i + 1}`}
                aria-current={i === active ? "true" : undefined}
                className={`w-2 h-2 rounded-full transition-all duration-300 ${
                  i === active
                    ? "bg-[#FF6B00] w-6 shadow-[0_0_0_4px_rgba(255,107,0,0.3)]"
                    : "bg-white/60 hover:bg-white/80 w-2"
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
