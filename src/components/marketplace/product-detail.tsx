"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { Check, Heart, Minus, Play, Plus, RotateCcw, ShieldCheck, ShoppingCart, Star, Truck, Zap, X } from "lucide-react"
import { addToCart } from "@/lib/marketplace-cart"
import { openCartPopup, openCheckout } from "@/lib/marketplace-events"
import { CompletePurchase } from "./complete-purchase"
import { marketImage } from "@/lib/marketplace-images"
import {
  readShipSelection, saveShipSelection, standardFee, STANDARD_FLAT_USD, EXPRESS_FLAT_USD, FREE_SHIP_THRESHOLD_USD, SHIP_COUNTRIES, DEFAULT_SHIP_COUNTRY, type ShipOption, type ShipSelection,
} from "@/lib/marketplace-shipping"
import { getGeoOnce, useGeoLocation } from "@/lib/tools-geo"
import { DeliveryPicker } from "./delivery-picker"
import { useMarketCurrency, useFxRate, currencyForCountry } from "@/lib/marketplace-pricing"
import { MarketPrice } from "./market-price"
import { fxFormat } from "@/lib/fx-shared"
import { SaleCountdown, useSaleEnd } from "./sale-countdown"
import { useProductDiscount } from "./market-flags"
import { rewriteProduct } from "@/lib/marketplace-copy"

interface Review {
  id: string
  author_name: string
  rating: number
  title: string | null
  comment: string | null
  created_at: string
}

interface Related {
  id: string
  product_name: string
  product_image_url: string | null
  original_price: number | null
  sale_price: number | null
  program_key: string | null
}

interface Product {
  id: string
  product_name: string
  product_description: string | null
  product_image_url: string | null
  original_price: number | null
  sale_price: number | null
  program_key: string | null
  category_slug: string | null
  subcategory_slug: string | null
  stock: number | null
  clicks: number | null
  cj_data: unknown
}

const RECENT_KEY = "tp_market_recent_v1"
const WISH_KEY = "tp_market_wish_v1"

const SWATCH_HEX: Record<string, string> = {
  black: "#1F2937", white: "#FFFFFF", red: "#DC2626", blue: "#2563EB",
  green: "#16A34A", yellow: "#EAB308", pink: "#EC4899", purple: "#9333EA",
  orange: "#F97316", gray: "#9CA3AF", grey: "#9CA3AF", silver: "#C0C0C0",
  gold: "#C9A227", brown: "#92400E", beige: "#E7D8C3", navy: "#1E3A8A",
}

function swatchFor(value: string): string | null {
  const v = value.toLowerCase()
  for (const [k, hex] of Object.entries(SWATCH_HEX)) {
    if (v.includes(k)) return hex
  }
  return null
}

interface VariantOpt {
  vid: string
  label: string
  price: number | null
  image: string
  stock: number | null
  weightGrams: number | null
}

export function formatWeight(g: number | null | undefined): string {
  const n = Number(g)
  if (!Number.isFinite(n) || n <= 0) return ""
  if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 2)}kg`
  return `${Math.round(n)}g`
}

export function neutralSku(id: string): string {
  return `TPM-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`
}

const splitParts = (s: string): string[] =>
  s.split(/[/;|]+/).map((x) => x.trim()).filter(Boolean)

function recordRecent(id: string) {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY)
    const arr = (raw ? JSON.parse(raw) : []) as string[]
    const next = [id, ...arr.filter((x) => x !== id)].slice(0, 8)
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
}

function Stars({ value, size = "h-4 w-4" }: { value: number; size?: string }) {
  return (
    <span className="flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className={`${size} ${i < Math.round(value) ? "fill-[#F59E0B] text-[#F59E0B]" : "text-slate-300"}`} />
      ))}
    </span>
  )
}

export interface ProductDetailData {
  short: string
  paras: string[]
  images: string[]
  /** Supplier description visuals (design banners, product samples). */
  descriptionImages?: string[]
  video?: string
  material?: string
  weightGrams?: number | null
}

function ProductDetailsTabs({
  description,
  paras,
  specs,
  descriptionImages,
}: {
  description: string | null
  paras: string[]
  specs: Array<{ k: string; v: string }>
  descriptionImages?: string[]
}) {
  const [tab, setTab] = useState<"desc" | "ship">("desc")
  const long = paras.length > 0 ? paras : description ? [description] : []
  return (
    <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-6">
      <div className="flex items-center gap-1 border-b border-[#E2E8F0] pb-0" role="tablist" aria-label="Product information">
        {([
          { id: "desc", label: "Description" },
          { id: "ship", label: "Shipping & Returns" },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium transition-colors ${tab === t.id ? "border-b-2 border-[#DC2626] text-[#0F172A]" : "text-slate-500 hover:text-[#0F172A]"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "desc" ? (
        <div className="space-y-3 pt-4">
          {long.length > 0 ? (
            long.map((para, i) => (
              <p key={i} className="text-sm leading-relaxed text-slate-700">{para}</p>
            ))
          ) : (
            <p className="pt-4 text-sm text-slate-500">Full details for this product are on the way - check back soon.</p>
          )}
          {(descriptionImages || []).length > 0 && (
            <div>
              <p className="pt-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Product guide &amp; samples
              </p>
              <div className="mt-2 space-y-2">
                {(descriptionImages || []).map((src, i) => (
                  <figure key={i} className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`Product detail ${i + 1}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-auto"
                      onError={(e) => { e.currentTarget.closest("figure")?.remove() }}
                    />
                  </figure>
                ))}
              </div>
            </div>
          )}
          <ul className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-2">
            {["Quality-checked before dispatch", "Secure payment on TechPivo Market", "Tracked delivery on every order", "30-day easy returns"].map((h) => (
              <li key={h} className="flex items-center gap-2 text-sm text-slate-600">
                <Check className="h-4 w-4 shrink-0 text-[#10B981]" /> {h}
              </li>
            ))}
          </ul>
          {specs.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-[#E2E8F0]">
              <table className="w-full text-sm">
                <caption className="bg-[#F8FAFC] px-3 py-2 text-left text-xs font-medium uppercase tracking-wider text-slate-500">
                  Specifications
                </caption>
                <tbody>
                  {specs.map((s) => (
                    <tr key={s.k} className="border-t border-[#E2E8F0]">
                      <th className="w-32 bg-[#F8FAFC] px-3 py-2 text-left font-medium text-slate-600">{s.k}</th>
                      <td className="px-3 py-2 text-slate-800">{s.v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3 pt-4 text-sm text-slate-600">
          <p><strong className="text-[#0F172A]">Standard (7–12 days):</strong> tracked delivery — <MarketPrice usd={STANDARD_FLAT_USD} />, free on orders over <MarketPrice usd={FREE_SHIP_THRESHOLD_USD} />.</p>
          <p><strong className="text-[#0F172A]">Express (3–7 days):</strong> priority tracked delivery — <MarketPrice usd={EXPRESS_FLAT_USD} /> flat.</p>
          <p><strong className="text-[#0F172A]">Courier options:</strong> live courier rates with tracking are shown above when available for your country.</p>
          <p><strong className="text-[#0F172A]">Returns:</strong> 30-day easy returns on every order. Need help? <Link href="/contact" className="font-semibold text-[#B45309] hover:underline">Contact us</Link>.</p>
        </div>
      )}
    </section>
  )
}

export function ProductDetail({
  product: p,
  reviews: initialReviews,
  related,
  deptSlug,
  detail,
  sold,
  hasSupplier,
}: {
  product: Product
  reviews: Review[]
  related: Related[]
  deptSlug: string | null
  detail: ProductDetailData
  sold: number
  hasSupplier: boolean
}) {
  const currency = useMarketCurrency()
  const rate = useFxRate(currency)
  // Geo-seed the default currency from the visitor's IP on first visit
  // (no stored preference), then let them switch freely.
  const { geo } = useGeoLocation()
  useEffect(() => {
    if (geo?.countryCode && typeof window !== "undefined") {
      try {
        const stored = window.localStorage.getItem("tp_market_currency_v1")
        if (!stored) {
          const seeded = currencyForCountry(geo.countryCode)
          window.localStorage.setItem("tp_market_currency_v1", seeded)
          window.dispatchEvent(new Event("tp-market-currency"))
        }
      } catch {
        // ignore
      }
    }
  }, [geo?.countryCode])
  const saleEnd = useSaleEnd(p.id)
  // Store-wide switch + per-product flag decide if the discount shows at all.
  const { pct: discount, oldPrice } = useProductDiscount(
    { price: Number(p.sale_price ?? p.original_price ?? 0), oldPrice: p.original_price ?? undefined, sale_pct: (p as { sale_pct?: number }).sale_pct },
    p.id
  )
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState(false)
  const lastAddRef = useRef(0)
  const [wished, setWished] = useState(false)
  const [reviews, setReviews] = useState<Review[]>(initialReviews)
  const [rName, setRName] = useState("")
  const [rTitle, setRTitle] = useState("")
  // No pre-selected stars — the shopper must tap an honest rating.
  const [rRating, setRRating] = useState(0)
  const [rText, setRText] = useState("")
  const [rSending, setRSending] = useState(false)
  const [rNotice, setRNotice] = useState("")
  const [showFull, setShowFull] = useState(false)

  // Live reviews: other shoppers' reviews appear without a reload.
  useEffect(() => {
    let alive = true
    let cleanup: (() => void) | null = null
    const reload = () => {
      fetch(`/api/marketplace/reviews?product_id=${encodeURIComponent(p.id)}`)
        .then((r) => r.json())
        .then((d) => {
          if (alive && Array.isArray(d?.reviews)) setReviews(d.reviews as Review[])
        })
        .catch(() => {})
    }
    ;(async () => {
      try {
        const { createClient } = await import("@/lib/supabase/client")
        const supabase = createClient()
        const ch = supabase
          .channel(`market_reviews_${p.id}_${Date.now()}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "marketplace_reviews", filter: `product_id=eq.${p.id}` }, () => reload())
          .subscribe()
        cleanup = () => {
          supabase.removeChannel(ch)
        }
      } catch {
        // realtime unavailable — form still posts, list refreshes on focus
      }
    })()
    const onFocus = () => reload()
    window.addEventListener("focus", onFocus)
    return () => {
      alive = false
      window.removeEventListener("focus", onFocus)
      try {
        cleanup?.()
      } catch {
        // ignore
      }
    }
  }, [p.id])
  const [variants, setVariants] = useState<VariantOpt[]>([])
  const [attrs, setAttrs] = useState<Array<{ name: string; values: string[] }>>([])
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [liveDetail, setLiveDetail] = useState<ProductDetailData | null>(null)

  // Default ship-to follows the shopper's real location (worldwide store).
  useEffect(() => {
    getGeoOnce()
      .then((g) => {
        const code = g?.countryCode?.toUpperCase()
        if (code && SHIP_COUNTRIES.some((c) => c.code === code)) setShipCountry(code)
      })
      .catch(() => {
        // keep default
      })
  }, [])
  useEffect(() => {
    fetch(`/api/marketplace/detail?product_id=${encodeURIComponent(p.id)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d && (d.short || (Array.isArray(d.paras) && d.paras.length > 0) || (Array.isArray(d.images) && d.images.length > 0) || d.video)) {
          setLiveDetail({
            short: typeof d.short === "string" ? d.short : "",
            paras: Array.isArray(d.paras) ? d.paras : [],
            images: Array.isArray(d.images) ? d.images : [],
            video: typeof d.video === "string" ? d.video : "",
            material: typeof d.material === "string" ? d.material : "",
            weightGrams: Number.isFinite(Number(d.weightGrams)) ? Number(d.weightGrams) : null,
          })
        }
      })
      .catch(() => {
        // base content stands
      })
  }, [p.id])
  const detailEff = liveDetail ?? detail
  const [shipOptions, setShipOptions] = useState<ShipOption[]>([])
  const [shipPick, setShipPick] = useState<ShipSelection | null>(null)
  const [shipCountry, setShipCountry] = useState(DEFAULT_SHIP_COUNTRY)

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(WISH_KEY)
      const arr = (raw ? JSON.parse(raw) : []) as string[]
      setWished(Array.isArray(arr) && arr.includes(p.id))
    } catch {
      // ignore
    }
    recordRecent(p.id)
    fetch("/api/marketplace/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: p.id }),
    }).catch(() => {
      // click tracking is best-effort
    })
    // Live supplier options (colors, sizes, types) for this product.
    fetch(`/api/marketplace/variants?product_id=${encodeURIComponent(p.id)}`)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.variants) && d.variants.length > 0) {
          setVariants(d.variants as VariantOpt[])
          const at = (Array.isArray(d?.attributes) ? d.attributes : []) as Array<{ name: string; values: string[] }>
          setAttrs(at)
          const init: Record<string, string> = {}
          at.forEach((a) => {
            if (a.values[0]) init[a.name] = a.values[0]
          })
          setPicked(init)
        }
      })
      .catch(() => {
        // options unavailable — base product still sells
      })
  }, [p.id])

  const selected: VariantOpt | null =
    variants.length > 0
      ? variants.find((v) => {
          const parts = splitParts(v.label)
          return attrs.every((a, i) => !picked[a.name] || parts[i] === picked[a.name])
        }) || null
      : null
  const activeWeight = selected?.weightGrams ?? detailEff.weightGrams ?? null

  useEffect(() => {
    setShipPick(readShipSelection())
    // Delivery options: live supplier courier rates (with markup) plus
    // store Standard / Express. The pick is honored at checkout.
    fetch(
      `/api/marketplace/shipping?product_id=${encodeURIComponent(p.id)}&variant_vid=${encodeURIComponent(selected?.vid || "")}&qty=${qty}&country=${encodeURIComponent(shipCountry)}&subtotal=${(price * qty).toFixed(2)}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.options) && d.options.length > 0) {
          setShipOptions(d.options as ShipOption[])
        }
      })
      .catch(() => {
        // options unavailable — store fallbacks still render below
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id, selected?.vid, qty, shipCountry])

  interface GalleryItem {
    type: "image" | "video"
    src: string
  }

  const gallery: GalleryItem[] = (() => {
    const items: GalleryItem[] = []
    if (detailEff.video) items.push({ type: "video", src: detailEff.video })
    const imgs = [p.product_image_url || "", ...(variants.map((v) => v.image).filter(Boolean) as string[]), ...detailEff.images]
    for (const src of [...new Set(imgs.filter(Boolean))]) items.push({ type: "image", src: marketImage(src) })
    return items.slice(0, 10)
  })()

  const [activeMedia, setActiveMedia] = useState<GalleryItem>({ type: "image", src: marketImage(p.product_image_url || "") })
  const [zoomOpen, setZoomOpen] = useState(false)

  useEffect(() => {
    if (selected?.image) setActiveMedia({ type: "image", src: marketImage(selected.image) })
  }, [selected?.image])

  useEffect(() => {
    setActiveMedia((cur) => {
      if (cur.src) return cur
      const first = gallery[0]
      return first || cur
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gallery.length])

  const basePrice = Number(p.sale_price ?? p.original_price ?? 0)
  const price = selected?.price ?? basePrice
  const showSale = discount > 0
  // Strike price must be a REAL gap above the RENDERED price - a variant can
  // override `price` up to (or past) original_price, which showed the same
  // figure twice ("₦104,190 ₦104,190 regular price").
  const strike = showSale && oldPrice != null && oldPrice > price * 1.02 ? oldPrice : null
  const avg = useMemo(
    () => (reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0),
    [reviews]
  )

  // Clean, human-readable copy for the product title + description.
  // CJ imports ship noisy keyword-stuffed copy — this rewrites it into short
  // friendly text that renders nicely on the product page.
  const rewritten = useMemo(
    () => rewriteProduct(p.product_name, p.product_description),
    [p.product_name, p.product_description]
  )

  const doAdd = () => {
    // Sync localStorage write — guard rapid double-clicks (400ms) so one
    // tap can never create a duplicate line. Popup opens only on success.
    const now = Date.now()
    if (now - lastAddRef.current < 400) return
    lastAddRef.current = now
    addToCart(p.id, qty, selected ? { vid: selected.vid, label: selected.label, image: selected.image || null } : null)
    setAdded(true)
    setTimeout(() => setAdded(false), 1600)
    openCartPopup(p.id)
  }
  const buyNow = () => {
    addToCart(p.id, qty, selected ? { vid: selected.vid, label: selected.label, image: selected.image || null } : null)
    openCheckout()
  }

  const submitReview = async () => {
    if (!rText.trim() || rSending) return
    if (rRating < 1) {
      setRNotice("Please tap a star rating first.")
      return
    }
    setRSending(true)
    setRNotice("")
    try {
      const res = await fetch("/api/marketplace/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product_id: p.id, author_name: rName.trim() || "Verified buyer", rating: rRating, title: rTitle.trim(), comment: rText.trim() }),
      })
      const data = await res.json()
      if (res.ok && data?.review) {
        setReviews((prev) => [data.review, ...prev])
        setRName("")
        setRTitle("")
        setRText("")
        setRRating(0)
        setRNotice("Thanks — your review is live.")
      } else {
        setRNotice(data?.error || "Could not submit your review.")
      }
    } catch {
      setRNotice("Could not submit your review.")
    } finally {
      setRSending(false)
    }
  }

  return (
    <div className="space-y-4 marketplace-body product-detail">
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <div className="flex gap-3">
            {gallery.length > 1 && (
              <div
                className="flex w-16 sm:w-20 shrink-0 flex-col gap-2 overflow-y-auto overflow-x-hidden pr-0.5"
                style={{ maxHeight: 480, scrollbarWidth: "thin" }}
                role="group"
                aria-label="Product gallery"
              >
                {gallery.slice(0, 10).map((g) => (
                  <button
                    key={`${g.type}:${g.src}`}
                    type="button"
                    onClick={() => setActiveMedia(g)}
                    aria-label={g.type === "video" ? "Play product video" : "View product image"}
                    aria-pressed={activeMedia.src === g.src && activeMedia.type === g.type}
                    className={`relative aspect-[3/4] w-full shrink-0 overflow-hidden rounded-lg border-2 bg-[#F8FAFC] transition-all ${activeMedia.src === g.src && activeMedia.type === g.type ? "border-[#F59E0B]" : "border-[#E2E8F0] hover:border-slate-400"}`}
                  >
                    {g.type === "video" ? (
                      <span className="flex h-full w-full flex-col items-center justify-center gap-1 bg-[#0F172A]">
                        <Play className="h-5 w-5 fill-white text-white" />
                        <span className="text-[9px] font-bold uppercase text-white/80">Video</span>
                      </span>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={g.src}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          const t = e.currentTarget
                          t.src = ""
                          t.style.display = "none"
                        }}
                      />
                    )}
                  </button>
                ))}
              </div>
            )}
            <div
              className="relative flex-1 min-w-0 rounded-xl overflow-hidden bg-[#F8FAFC] border border-[#E2E8F0] aspect-square cursor-pointer"
              onClick={() => activeMedia.type === "image" && setZoomOpen(true)}
            >
              {activeMedia.type === "video" ? (
                <video src={activeMedia.src} controls playsInline preload="metadata" className="w-full h-full object-cover" />
              ) : activeMedia.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeMedia.src}
                  alt={p.product_name}
                  loading="eager"
                  decoding="async"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const t = e.currentTarget
                    t.src = ""
                    t.style.display = "none"
                  }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-300 text-sm">No image</div>
              )}
              {strike && (
                <span className="absolute top-3 left-3 bg-[#EF4444] text-white text-xs font-bold px-2 py-1 rounded-full">
                  -{discount > 0 ? discount : Math.round((1 - price / strike) * 100)}%
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 mt-3 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-[#10B981]" />
            <span>Quality checked by the TechPivo editorial team</span>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            <span>SKU: <strong className="text-[#0F172A]">{neutralSku(p.id)}</strong></span>
            {sold > 0 && <span><strong className="text-[#0F172A]">{sold}</strong> sold</span>}
            {hasSupplier && <span>Ships from: <strong className="text-[#0F172A]">China</strong></span>}
          </div>
          <h1 className="text-lg sm:text-2xl font-medium text-[#222222] tracking-tight leading-tight">{rewritten.title}</h1>
          {rewritten.short && (
            <p className="mt-1 rounded-lg border border-[#F59E0B]/20 bg-[#FFFBEB]/50 px-3.5 py-2 text-sm text-slate-700 leading-relaxed">
              {rewritten.short}
            </p>
          )}
          <div className="flex items-center gap-2 mt-1">
            <Stars value={avg} />
            <span className="text-sm text-slate-500">
              {reviews.length > 0 ? `${avg.toFixed(1)} · ${reviews.length} review${reviews.length === 1 ? "" : "s"}` : "No reviews yet"}
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-4 flex-wrap">
            <MarketPrice usd={price} className={`text-3xl font-extrabold ${strike ? "text-[#EF4444]" : "text-[#0F172A]"}`} />
            {strike && (
              <span className="flex items-baseline gap-1.5">
                <MarketPrice usd={strike} className="text-lg text-slate-400 line-through" title="Regular price" />
                <span className="text-xs text-slate-400">regular price</span>
              </span>
            )}
            {strike && saleEnd.trim() && <SaleCountdown endAt={saleEnd} prefix="Sale ends in" />}
          </div>
          {strike && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 text-xs font-bold text-[#047857]">
              You save <MarketPrice usd={Math.round((strike - price) * 100) / 100} /> ({discount > 0 ? `${discount}%` : `${Math.round((1 - price / strike) * 100)}%`} off)
            </p>
          )}
          {rewritten.paras.length > 0 && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowFull((prev) => !prev)}
                className="flex items-center gap-1 text-xs font-semibold text-[#B45309] hover:text-[#D97706] hover:underline"
              >
                {showFull ? "Read less" : "Read full description"} <span>▾</span>
              </button>
              <div
                className={`text-sm text-slate-700 leading-relaxed space-y-3 mt-2 ${showFull ? "" : "hidden"}`}
              >
                {rewritten.paras.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
            </div>
          )}

          {/* supplier options — colors, sizes, types */}
          {attrs.length > 0 && (
            <div className="mt-5 space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              {attrs.map((a) => {
                const isColor = a.name.toLowerCase() === "color"
                return (
                  <div key={a.name}>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      {a.name}: <span className="text-[#0F172A] normal-case">{picked[a.name]}</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {a.values.map((v) => {
                        const on = picked[a.name] === v
                        if (isColor) {
                          // Prefer the option's own photo (AliExpress-style
                          // image swatch), fall back to a color dot.
                          const opt = variants.find((vv) => splitParts(vv.label)[attrs.indexOf(a)] === v)
                          const hex = swatchFor(v)
                          if (opt?.image) {
                            return (
                              <button
                                key={v}
                                type="button"
                                title={v}
                                aria-label={`Select color ${v}`}
                                aria-pressed={on}
                                onClick={() => setPicked((m) => ({ ...m, [a.name]: v }))}
                                className={`relative h-12 w-12 overflow-hidden rounded-lg border-2 transition-all ${on ? "scale-105 border-[#DC2626]" : "border-[#E2E8F0] hover:border-slate-400"}`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={marketImage(opt.image)}
                                  alt={v}
                                  loading="lazy"
                                  decoding="async"
                                  className="h-full w-full object-cover"
                                  onError={(e) => {
                                    const t = e.currentTarget
                                    t.src = ""
                                    t.style.display = "none"
                                  }}
                                />
                                {on && (
                                  <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                                    <Check className="h-4 w-4 text-white" />
                                  </span>
                                )}
                              </button>
                            )
                          }
                          return (
                            <button
                              key={v}
                              type="button"
                              title={v}
                              aria-label={`Select color ${v}`}
                              aria-pressed={on}
                              onClick={() => setPicked((m) => ({ ...m, [a.name]: v }))}
                              className={`flex h-9 items-center gap-1.5 rounded-full border-2 py-1 pl-1.5 pr-3 transition-all ${on ? "border-[#DC2626] bg-[#FEF2F2]" : "border-[#E2E8F0] hover:border-slate-400"}`}
                            >
                              <span className="h-6 w-6 rounded-full border border-black/10" style={{ background: hex || "#F1F5F9" }} />
                              <span className="text-xs font-semibold text-[#0F172A]">{v}</span>
                            </button>
                          )
                        }
                        return (
                          <button
                            key={v}
                            type="button"
                            aria-pressed={on}
                            onClick={() => setPicked((m) => ({ ...m, [a.name]: v }))}
                            className={`min-w-10 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${on ? "border-[#DC2626] bg-[#DC2626] text-white" : "border-[#CBD5E1] bg-white text-slate-600 hover:border-[#DC2626]"}`}
                          >
                            {v}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
              {selected?.stock != null && (
                <p className="text-[11px] text-slate-500">
                  {selected.stock > 0 ? `${selected.stock} available in this option` : "Made to order in this option"}
                </p>
              )}
            </div>
          )}

          {/* delivery — ship-to country + method, CJ style */}
          <div className="mt-5">
            <DeliveryPicker
              country={shipCountry}
              onCountry={setShipCountry}
              options={shipOptions}
              fallbackOptions={[
                { id: "standard", name: "Standard", eta: "7–12 days", feeUsd: standardFee(price * qty), source: "store" },
                { id: "express", name: "Express", eta: "3–7 days", feeUsd: 19, source: "store" },
              ]}
              value={shipPick}
              hideFees
              onChange={(sel) => {
                setShipPick(sel)
                saveShipSelection(sel)
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-5">
            <span className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-700">Qty</span>
              <span className="flex items-center border border-[#CBD5E1] rounded-lg overflow-hidden">
                <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-2 hover:bg-slate-100" aria-label="Decrease quantity">
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center text-sm font-bold tabular-nums">{qty}</span>
                <button onClick={() => setQty((q) => Math.min(99, q + 1))} className="px-3 py-2 hover:bg-slate-100" aria-label="Increase quantity">
                  <Plus className="h-4 w-4" />
                </button>
              </span>
            </span>
            {activeWeight ? (
              <span className="text-xs text-slate-500">{formatWeight(activeWeight)} · {selected?.stock != null && selected.stock > 0 ? `${selected.stock} available` : p.stock != null && p.stock > 0 ? `${p.stock} in stock` : "In stock"} · ships in 1–3 days</span>
            ) : p.stock != null ? (
              <span className="text-xs text-slate-500">{p.stock > 0 ? `${p.stock} in stock` : "Ships on demand"} · ships in 1–3 days</span>
            ) : (
              <span className="text-xs text-slate-500">In stock · ships in 1–3 days</span>
            )}
          </div>

          {/* The classic pair shoppers expect: bag it, or skip straight
              to payment. Add-on upsells live in one box below with a single
              action, so nothing here competes. */}
          <div className="flex flex-col sm:flex-row gap-2 mt-4">
            <button
              onClick={doAdd}
              className={`flex-1 text-sm font-bold py-3.5 rounded-xl transition-all flex items-center justify-center gap-2 ${added ? "bg-[#0B0F19] text-white" : "bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A] active:scale-[0.99]"}`}
            >
              {added ? <><Check className="h-4 w-4" strokeWidth={3} /> Added to bag</> : <><ShoppingCart className="h-4 w-4" /> Add to Bag</>}
            </button>
            <button onClick={buyNow} className="flex-1 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-bold py-3.5 rounded-xl transition-all active:scale-[0.99] flex items-center justify-center gap-2">
              <Zap className="h-4 w-4" /> Buy Now
            </button>
            <button
              onClick={() => {
                setWished((w) => {
                  const next = !w
                  try {
                    const raw = window.localStorage.getItem(WISH_KEY)
                    const arr = (raw ? JSON.parse(raw) : []) as string[]
                    const ids = Array.isArray(arr) ? arr.filter((x) => x !== p.id) : []
                    if (next) ids.push(p.id)
                    window.localStorage.setItem(WISH_KEY, JSON.stringify(ids))
                  } catch {
                    // ignore
                  }
                  return next
                })
              }}
              aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}
              aria-pressed={wished}
              className={`px-4 rounded-lg border flex items-center justify-center transition-colors ${wished ? "border-[#EF4444] text-[#EF4444]" : "border-[#E2E8F0] text-slate-500 hover:text-[#EF4444]"}`}
            >
              <Heart className={`h-5 w-5 ${wished ? "fill-current" : ""}`} />
            </button>
          </div>

          <div className="mt-4">
            <CompletePurchase
              productId={p.id}
              mainName={p.product_name}
              mainPrice={price}
              mainWas={strike ? strike * qty : null}
              mainVariant={selected ? { vid: selected.vid, label: selected.label } : null}
              mainQty={qty}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-5 text-xs">
            <div className="flex items-center gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2.5">
              <Truck className="h-4 w-4 text-[#10B981] shrink-0" />
              <span className="text-slate-600">Express 7–12 days, tracked worldwide</span>
            </div>
            <div className="flex items-center gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2.5">
              <RotateCcw className="h-4 w-4 text-[#F59E0B] shrink-0" />
              <span className="text-slate-600">30-day easy returns</span>
            </div>
            <div className="flex items-center gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2.5">
              <ShieldCheck className="h-4 w-4 text-[#0F172A] shrink-0" />
              <span className="text-slate-600">Secure checkout</span>
            </div>
          </div>
        </div>
      </section>

      {/* sticky bottom mobile action bar — Jumia/Temu/Amazon style */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50 h-[88px] bg-white border-t border-[#E2E8F0] shadow-[0_-4px_16px_rgba(15,23,42,0.12)]">
        <div className="grid grid-cols-4 gap-0.5 px-3 py-2.5">
          <button onClick={doAdd} className="flex flex-col items-center gap-0.5 rounded-lg bg-[#F59E0B] px-2 py-2 text-xs font-bold text-[#0F172A] shadow-md">
            <ShoppingCart className="h-4 w-4" />
            <span>Add to Bag</span>
          </button>
          <button onClick={buyNow} className="flex flex-col items-center gap-0.5 rounded-lg bg-[#DC2626] px-2 py-2 text-xs font-bold text-white shadow-md">
            <Zap className="h-4 w-4" />
            <span>Buy Now</span>
          </button>
          <button onClick={() => { setWished((w) => { const next = !w; try { const raw = window.localStorage.getItem(WISH_KEY); const arr = (raw ? JSON.parse(raw) : []) as string[]; const ids = Array.isArray(arr) ? arr.filter((x) => x !== p.id) : []; if (next) ids.push(p.id); window.localStorage.setItem(WISH_KEY, JSON.stringify(ids)); } catch {}; return next; }) }} aria-label={wished ? "Remove from wishlist" : "Add to wishlist"} className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-2 text-xs transition-colors ${wished ? "text-[#EF4444] bg-[#FEF2F2]" : "text-slate-500 hover:text-[#EF4444] hover:bg-slate-100"}`}>
            <Heart className={`h-4 w-4 ${wished ? "fill-current" : ""}`} />
            <span>{wished ? "Saved" : "Save"}</span>
          </button>
          <button className="flex flex-col items-center gap-0.5 rounded-lg bg-[#0F172A] px-2 py-2 text-xs font-bold text-white">
            <Truck className="h-4 w-4" />
            <span>Ship</span>
          </button>
        </div>
      </div>

      <div className="lg:hidden h-[88px]" />

      {/* Full-screen image viewer (mobile) — pinch-to-zoom style tap to enlarge */}
      {zoomOpen && activeMedia.type === "image" && (
        <div
          className="fixed inset-0 z-[100] bg-black/[95] flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen product image"
          onClick={(e) => {
            if (e.target === e.currentTarget) setZoomOpen(false)
          }}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            className="absolute top-4 left-4 z-10 w-10 h-10 rounded-full bg-white/20 text-white flex items-center justify-center"
            aria-label="Close image"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={activeMedia.src}
            alt={p.product_name}
            className="relative z-0 max-w-full max-h-[85vh] object-contain"
            onClick={() => setZoomOpen(false)}
          />
          <span className="mt-3 text-xs text-white/70">
            {gallery.findIndex((g) => g.src === activeMedia.src) + 1} / {gallery.filter((g) => g.type === "image").length}
          </span>
        </div>
      )}

      <ProductDetailsTabs
        description={p.product_description}
        paras={detailEff.paras}
        descriptionImages={detailEff.descriptionImages || []}
        specs={[
          { k: "SKU", v: neutralSku(p.id) },
          ...(detailEff.material ? [{ k: "Material", v: detailEff.material }] : []),
          ...(activeWeight ? [{ k: "Weight", v: formatWeight(activeWeight) }] : []),
        ]}
      />

      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-6">
          <h2 className="text-lg font-medium text-[#222222]">Customer reviews</h2>
        {reviews.length === 0 ? (
          <p className="text-sm text-slate-500 mt-2">No reviews yet — share the first one below.</p>
        ) : (
          <div className="grid gap-3 mt-3">
            {reviews.map((r) => (
              <div key={r.id} className="border border-[#E2E8F0] rounded-xl p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[#222222]">{r.author_name}</span>
                  <Stars value={r.rating} size="h-3.5 w-3.5" />
                </div>
                {r.title && <p className="text-sm font-medium text-slate-700 mt-1">{r.title}</p>}
                {r.comment && <p className="text-sm text-slate-600 mt-1">{r.comment}</p>}
                <p className="text-[11px] text-slate-400 mt-1">{new Date(r.created_at).toLocaleDateString()}</p>
              </div>
            ))}
          </div>
        )}
        <div className="mt-4 border-t border-[#E2E8F0] pt-4 space-y-2">
          <h3 className="text-sm font-medium text-[#222222]">Write a review</h3>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={rName} onChange={(e) => setRName(e.target.value)} placeholder="Your name (optional)" className="border rounded-lg px-3 py-2 text-sm flex-1 focus:outline-none focus:border-[#F59E0B]" maxLength={60} />
            <div className="flex items-center gap-1 border rounded-lg px-3 py-2" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" onClick={() => setRRating(n)} aria-label={`${n} star${n === 1 ? "" : "s"}`} aria-pressed={rRating === n}>
                  <Star className={`h-5 w-5 ${n <= rRating ? "fill-[#F59E0B] text-[#F59E0B]" : "text-slate-300"}`} />
                </button>
              ))}
            </div>
          </div>
          <input value={rTitle} onChange={(e) => setRTitle(e.target.value)} placeholder="Review headline (optional)" className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#F59E0B]" maxLength={120} />
          <textarea value={rText} onChange={(e) => setRText(e.target.value)} placeholder="What did you like about this product?" rows={3} maxLength={1000} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#F59E0B]" />
          {rNotice && <p className="text-xs text-slate-600">{rNotice}</p>}
          <button onClick={submitReview} disabled={rSending || !rText.trim()} className="bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A] text-sm font-bold px-5 py-2.5 rounded-lg disabled:opacity-50">
            {rSending ? "Posting..." : "Post review"}
          </button>
        </div>
      </section>

      {related.length > 0 && (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-medium text-[#222222]">Similar products</h2>
            {deptSlug && (
              <Link href={`/marketplace/category/${deptSlug}`} className="text-sm text-[#B45309] hover:text-[#D97706] font-semibold">
                Shop all →
              </Link>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {related.map((r) => (
              <Link key={r.id} href={`/marketplace/product/${r.id}`} className="group bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 hover:bg-slate-100 transition-colors">
                <div className="aspect-square bg-white rounded-lg overflow-hidden mb-2">
                  {r.product_image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={marketImage(r.product_image_url)} alt={r.product_name} loading="lazy" decoding="async" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  ) : null}
                </div>
                <h3 className="text-sm font-medium text-[#222222] line-clamp-1">{r.product_name}</h3>
                <p className="text-base font-bold text-[#0F172A] mt-1"><MarketPrice usd={Number(r.sale_price ?? r.original_price ?? 0)} /></p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
