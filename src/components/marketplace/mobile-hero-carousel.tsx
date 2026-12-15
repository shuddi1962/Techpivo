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
 * Images render object-contain so uploaded artwork is never cropped.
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
  const durationMs = Math.max(100, Number(transition?.durationMs ?? 400))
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
  const aspectRatio = Math.max(0.5, Number(settings?.upload?.aspectRatio ?? 2.4))

  const [dims, setDims] = useState<Record<string, number>>({})
  const note = useCallback((id: string, e: React.SyntheticEvent<HTMLImageElement>) => {
    const el = e.currentTarget
    if (el.naturalWidth > 0 && el.naturalHeight > 0) {
      const r = el.naturalWidth / el.naturalHeight
      setDims((d) => (d[id] ? d : { ...d, [id]: r }))
    }
  }, [])
  const [index, setIndex] = useState(0)
  const [dragDx, setDragDx] = useState(0)
  const [dragging, setDragging] = useState(false)
  const viewportRef = useRef<HTMLDivElement>(null)
  const dragState = useRef<{ x: number; w: number; moved: boolean } | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const userInteractingRef = useRef(false)
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // NOTE: goTo -> startInterval -> next -> goTo is a dependency cycle, so the
  // restart function is held in a ref (same pattern as prior TDZ fix).
  const startIntervalRef = useRef<() => void>(() => {})

  const pauseAndResume = useCallback(() => {
    if (!pauseOnInteraction) return
    userInteractingRef.current = true
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
    resumeTimerRef.current = setTimeout(() => {
      userInteractingRef.current = false
      startIntervalRef.current()
    }, 3000)
  }, [pauseOnInteraction])

  const goTo = useCallback(
    (i: number) => {
      const clamped = Math.max(0, Math.min(slides.length - 1, i))
      setIndex(clamped)
      setDragDx(0)
      pauseAndResume()
    },
    [slides.length, pauseAndResume],
  )

  const prev = useCallback(() => {
    if (slides.length <= 1) return
    goTo(index === 0 ? slides.length - 1 : index - 1)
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
  startIntervalRef.current = startInterval

  // Auto-rotate at the configured interval.
  useEffect(() => {
    startInterval()
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
    }
  }, [startInterval])

  // Keep index in range when the slide list shrinks.
  useEffect(() => {
    if (index > slides.length - 1) setIndex(Math.max(0, slides.length - 1))
  }, [slides.length, index])

  // ---- pointer-drag swipe (works for touch + mouse; vertical page scroll is
  // never blocked because the container keeps touch-action: pan-y) ----
  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (slides.length <= 1) return
      if (e.pointerType === "mouse" && e.button !== 0) return
      dragState.current = { x: e.clientX, w: viewportRef.current?.clientWidth || 1, moved: false }
      setDragging(true)
      try {
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      } catch {
        // pointer capture is best-effort
      }
    },
    [slides.length],
  )

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const st = dragState.current
    if (!st) return
    const dx = e.clientX - st.x
    if (Math.abs(dx) > 6) st.moved = true
    setDragDx(dx)
  }, [])

  const endDrag = useCallback(
    (e: React.PointerEvent) => {
      const st = dragState.current
      dragState.current = null
      setDragging(false)
      try {
        ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
      } catch {
        // ignore
      }
      if (!st) {
        setDragDx(0)
        return
      }
      const dx = e.clientX - st.x
      const threshold = Math.min(80, st.w * 0.18)
      setDragDx(0)
      if (st.moved) pauseAndResume()
      if (dx <= -threshold) {
        goTo(index === slides.length - 1 ? index : index + 1)
      } else if (dx >= threshold) {
        goTo(index === 0 ? index : index - 1)
      }
    },
    [index, slides.length, goTo, pauseAndResume],
  )

  // Suppress link navigation when the gesture was a drag, not a tap.
  const suppressClickRef = useRef(false)
  const onClickCapture = useCallback((e: React.MouseEvent) => {
    if (dragState.current?.moved || suppressClickRef.current) {
      e.preventDefault()
      e.stopPropagation()
      suppressClickRef.current = false
    }
  }, [])
  useEffect(() => {
    if (!dragging && dragDx === 0) return
    suppressClickRef.current = true
    const t = setTimeout(() => {
      suppressClickRef.current = false
    }, 400)
    return () => clearTimeout(t)
  }, [dragging, dragDx])

  if (slides.length === 0) return null

  const isFade = effect === "fade"

  return (
    <section className={cn("w-full mb-4", className)}>
      <div
        ref={viewportRef}
        className="relative w-full overflow-hidden rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] select-none"
        style={{ aspectRatio: String(dims[slides[index]?.id] ?? aspectRatio), touchAction: "pan-y" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
      >
        {isFade ? (
          // Fade effect: stacked absolute layers, opacity cross-fade.
          slides.map((s, i) => {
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
                    <div className="relative w-full h-full overflow-hidden rounded-2xl bg-slate-100">
                      <img
                        src={image}
                        alt={s.name || ""}
                        loading={i === 0 ? "eager" : "lazy"}
                        decoding="async"
                        draggable={false}
                        onLoad={(e) => note(s.id, e)} className="w-full h-full object-contain"
                      />
                      <span className="absolute inset-0 bg-black/10" />
                    </div>
                  </Link>
                ) : (
                  <div className="relative w-full h-full overflow-hidden rounded-2xl bg-slate-100">
                    <img
                      src={image}
                      alt={s.name || ""}
                      loading={i === 0 ? "eager" : "lazy"}
                      decoding="async"
                      draggable={false}
                      onLoad={(e) => note(s.id, e)} className="w-full h-full object-contain"
                    />
                    <span className="absolute inset-0 bg-black/5" />
                  </div>
                )}
              </div>
            )
          })
        ) : (
          // Slide effect: transform track - honours durationMs, drag to swipe.
          <div
            className="flex h-full w-full will-change-transform"
            style={{
              transform: `translateX(calc(${-index * 100}% + ${dragDx}px))`,
              transition: dragging ? "none" : `transform ${durationMs}ms cubic-bezier(0.4, 0, 0.2, 1)`,
            }}
          >
            {slides.map((s, i) => {
              const href = s.link ? cleanLink(s.link) : ""
              const image = marketImage(s.image)
              return (
                <div
                  key={`mobile-hero-${s.id}-${i}`}
                  className="h-full w-full flex-shrink-0"
                  aria-hidden={i !== index}
                >
                  {href ? (
                    <Link
                      href={href}
                      aria-label={s.name || `Banner ${i + 1}`}
                      className="block h-full"
                      tabIndex={i === index ? 0 : -1}
                    >
                      <div className="relative w-full h-full overflow-hidden rounded-2xl bg-slate-100">
                        <img
                          src={image}
                          alt={s.name || ""}
                          loading={i === 0 ? "eager" : "lazy"}
                          decoding="async"
                          draggable={false}
                          onLoad={(e) => note(s.id, e)} className="w-full h-full object-contain"
                        />
                        <span className="absolute inset-0 bg-black/10" />
                      </div>
                    </Link>
                  ) : (
                    <div className="relative w-full h-full overflow-hidden rounded-2xl bg-slate-100">
                      <img
                        src={image}
                        alt={s.name || ""}
                        loading={i === 0 ? "eager" : "lazy"}
                        decoding="async"
                        draggable={false}
                        onLoad={(e) => note(s.id, e)} className="w-full h-full object-contain"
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

        {/* Pagination dots */}
        {showDots && slides.length > 1 && (
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5">
            {slides.map((s, i) => (
              <button
                key={`mobile-hero-dot-${s.id}-${i}`}
                type="button"
                aria-label={`Go to banner ${i + 1}`}
                aria-current={i === index}
                onClick={() => goTo(i)}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-300",
                  i === index ? "w-5 bg-white shadow" : "w-1.5 bg-white/60 hover:bg-white/80",
                )}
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
