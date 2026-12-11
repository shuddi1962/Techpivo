"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronRight, Clock, ImagePlus, LayoutGrid, Plus, Save, Settings2, Trash2, X, Zap, Flame } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { marketBtnPrimaryCls, marketBtnDarkCls, MarketBadge, MarketField, MarketLoading, MarketModal, MarketPageBar } from "@/components/admin/marketplace-ui"
import { cleanBannerLink, isoToLocalInput, OCCASION_TILE_META, type DealSectionsSettings, type PromoSlide, type FlashSection, type TimedDealSection, type OccasionTileOverride } from "@/lib/marketplace-banners"
import { marketImage } from "@/lib/marketplace-images"
import { cn } from "@/lib/utils"

const inputCls =
  "w-full border rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:border-amber-500"

const PICK_ID = /^[0-9a-f-]{36}$/

function nextId(): string {
  return `ps-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

interface PickItem {
  id: string
  name: string
  image: string | null
  price: number
}

// ---------------------------------------------------------------------------
// Product picker: pick a CATEGORY first, then select products from it.
// (Free-text search stays as a fallback - best sellers first everywhere.)
// ---------------------------------------------------------------------------
function ProductPicker({
  open,
  onClose,
  selected,
  onChange,
}: {
  open: boolean
  onClose: () => void
  selected: string[]
  onChange: (ids: string[]) => void
}) {
  interface CatOption {
    value: string
    label: string
  }
  const [cats, setCats] = useState<CatOption[]>([])
  const [catPick, setCatPick] = useState("")
  const [q, setQ] = useState("")
  const [items, setItems] = useState<PickItem[]>([])
  const [loading, setLoading] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set(selected))

  useEffect(() => {
    if (!open) return
    setPicked(new Set(selected))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Live category tree -> flat options (departments + their subcategories).
  useEffect(() => {
    if (!open || cats.length > 0) return
    let alive = true
    fetch("/api/marketplace/categories", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive) return
        const tree = (d?.tree || []) as Array<{ name: string; slug: string; subs?: Array<{ name: string; slug: string }> }>
        const opts: CatOption[] = [{ value: "", label: "All categories (best sellers first)" }]
        for (const dep of tree) {
          opts.push({ value: dep.slug, label: dep.name })
          for (const s of dep.subs || []) {
            opts.push({ value: `${dep.slug}|${s.slug}`, label: `- ${s.name}` })
          }
        }
        setCats(opts)
      })
      .catch(() => setCats([{ value: "", label: "All categories (best sellers first)" }]))
    return () => {
      alive = false
    }
  }, [open, cats.length])

  // Products of the picked category (or global best sellers / search hits).
  useEffect(() => {
    if (!open) return
    let alive = true
    setLoading(true)
    const [category, subcategory] = catPick.split("|")
    const params = new URLSearchParams({ section: "products", size: "60", sort: "clicks" })
    if (category) params.set("category", category)
    if (subcategory) params.set("subcategory", subcategory)
    const text = q.trim()
    if (text.length >= 2) params.set("q", text)
    fetch(`/admin/marketplace/api?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive) return
        const rows = (data?.products || []) as Array<{
          id: string
          product_name: string
          product_image_url: string | null
          sale_price: number | null
          original_price: number | null
        }>
        setItems(
          rows.map((r) => ({
            id: r.id,
            name: r.product_name || r.id,
            image: r.product_image_url || null,
            price: Number(r.sale_price ?? r.original_price ?? 0),
          }))
        )
      })
      .catch(() => {
        if (alive) setItems([])
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [open, catPick, q])

  const toggle = (id: string) => {
    setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  }

  return (
    <MarketModal open={open} onClose={onClose} title="Pick products from the catalogue" desc="Choose a category first, then tick the products this section should show. Only existing catalogue products can be used.">
      <div className="space-y-3">
        <label className="block">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Category</span>
          <select
            value={catPick}
            onChange={(e) => {
              setCatPick(e.target.value)
              setQ("")
            }}
            className={`${inputCls} text-xs mt-1`}
          >
            {cats.map((c) => (
              <option key={c.value || "all"} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs font-bold text-slate-600">
          <SearchIcon className="h-3.5 w-3.5 shrink-0" />
          Search within {catPick ? "this category" : "the catalogue"} (optional)
        </label>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Product name..."
          className={`${inputCls} text-xs`}
        />
        {loading ? (
          <p className="px-4 py-3 text-xs text-slate-400 text-center">Loading products...</p>
        ) : items.length === 0 ? (
          <p className="px-4 py-3 text-xs text-slate-400 text-center">
            {q.length >= 2 ? "No products match." : "No products in this category."}
          </p>
        ) : (
          <ul className="max-h-[300px] overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
            {items.map((it) => (
              <li key={it.id} onClick={() => toggle(it.id)} className="cursor-pointer px-3 py-2.5 hover:bg-slate-50 group" style={{ userSelect: "none" }}>
                <div className="flex items-center gap-3">
                  <span className="relative shrink-0 flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-slate-300">{it.name.charAt(0).toUpperCase()}</span>
                    {it.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={marketImage(it.image)}
                        alt=""
                        className="absolute inset-0 h-full w-full object-cover"
                        onError={(e) => { e.currentTarget.style.display = "none" }}
                      />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-900 group-hover:text-[#0F172A]">{it.name}</div>
                    <div className="text-[11px] font-bold text-[#EF4444]">${it.price.toFixed(2)}</div>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                    picked.has(it.id) ? "bg-amber-100 text-amber-800 border-amber-200" : "border-slate-200 text-slate-400"
                  }`}>
                    {picked.has(it.id) ? "Added" : "Add"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between px-3 pt-2">
          <span className="text-xs text-slate-500">{picked.size} selected</span>
          <button
            type="button"
            onClick={() => {
              onChange(Array.from(picked))
              onClose()
            }}
            disabled={picked.size === 0}
            className={cn(marketBtnPrimaryCls, "px-4 py-2 text-xs font-bold", picked.size === 0 && "opacity-50")}
          >
            {picked.size === 0 ? "Pick products" : "Use selected"}
          </button>
        </div>
      </div>
    </MarketModal>
  )
}

// Picked-product chips: resolve ids to real thumbnails + names so admins see
// WHAT they picked (raw uuids look like broken entries). Letter chip behind
// every photo; removed products show as "missing" instead of vanishing.
function PickChips({ ids, onRemove }: { ids: string[]; onRemove: (id: string) => void }) {
  const key = ids.join(",")
  const [items, setItems] = useState<PickItem[]>([])
  useEffect(() => {
    const list = key ? key.split(",").filter((id) => PICK_ID.test(id)) : []
    if (list.length === 0) {
      setItems([])
      return
    }
    let alive = true
    fetch(`/admin/marketplace/api?section=products&ids=${encodeURIComponent(list.join(","))}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive) return
        const rows = (d?.products || []) as Array<{
          id: string
          product_name: string
          product_image_url: string | null
          sale_price: number | null
          original_price: number | null
        }>
        const by = new Map(rows.map((r) => [r.id, r]))
        setItems(
          list.map((id) => {
            const r = by.get(id)
            return {
              id,
              name: r?.product_name ? r.product_name.slice(0, 60) : `${id.slice(0, 8)} (missing)`,
              image: r?.product_image_url || null,
              price: Number(r?.sale_price ?? r?.original_price ?? 0),
            }
          })
        )
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [key])
  if (ids.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2">
      {(items.length > 0 ? items : ids.map((id) => ({ id, name: id.slice(0, 8), image: null, price: 0 }))).map((it) => (
        <span key={it.id} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs">
          <span className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-100 bg-slate-50">
            <span className="flex h-full w-full items-center justify-center text-[9px] font-bold text-slate-300">{(it.name || "?").charAt(0).toUpperCase()}</span>
            {it.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={marketImage(it.image)}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = "none"
                }}
              />
            )}
          </span>
          <span className="truncate text-slate-700 font-medium max-w-[150px]" title={it.name}>{it.name}</span>
          <button
            type="button"
            onClick={() => onRemove(it.id)}
            aria-label="Remove product"
            className="rounded p-1 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
    </div>
  )
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      className={className}
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
  )
}

// ---------------------------------------------------------------------------
// ISO datetime-local input helper (stores UTC ISO, shows local wall time)
// ---------------------------------------------------------------------------
function DateTimeInput({
  value,
  onChange,
  label,
  hint,
}: {
  value: string
  onChange: (v: string) => void
  label: string
  hint?: string
}) {
  const local = isoToLocalInput(value)
  return (
    <MarketField label={label} hint={hint}>
      <input
        type="datetime-local"
        value={local}
        onChange={(e) => onChange(e.target.value || "")}
        className={`${inputCls} text-xs`}
      />
    </MarketField>
  )
}

// ---------------------------------------------------------------------------
// Section editor card (Flash / Lightning / Clearance share this shape)
// ---------------------------------------------------------------------------
function TimedSectionEditor({
  key,
  label,
  hint,
  icon: Icon,
  section,
  onChange,
}: {
  key: "flash" | "lightning" | "clearance"
  label: string
  hint: string
  icon: any
  section: FlashSection | TimedDealSection
  onChange: (patch: Partial<FlashSection | TimedDealSection>) => void
}) {
  const [openPicker, setOpenPicker] = useState(false)
  return (
    <div className="rounded-xl border bg-white p-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Icon className="h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="text-sm font-semibold text-slate-900">{label}</p>
            <p className="text-[11px] text-slate-500">{hint}</p>
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <input
            type="checkbox"
            checked={section.enabled !== false}
            onChange={(e) => onChange({ enabled: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300"
          />
          Show on homepage
        </label>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <label className="block">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Heading</span>
          <input
            value={section.title}
            onChange={(e) => onChange({ title: e.target.value })}
            maxLength={60}
            className={`${inputCls} text-xs mt-1`}
          />
        </label>
        <label className="block">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">&ldquo;See all&rdquo; links to</span>
          <input
            value={section.link}
            onChange={(e) => onChange({ link: cleanBannerLink(e.target.value) || "" })}
            placeholder="/marketplace/deals or /marketplace/category/…"
            className={`${inputCls} text-xs mt-1`}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Limited-time / stock text</span>
          <input
            value={(section as TimedDealSection).limitedText || ""}
            onChange={(e) => onChange({ limitedText: e.target.value })}
            maxLength={40}
            className={`${inputCls} text-xs mt-1`}
          />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Max products shown</span>
          <input
            type="number"
            min="1"
            max="24"
            value={String((section as TimedDealSection).maxProducts || 6)}
            onChange={(e) => {
              const n = Math.max(1, Math.min(24, Number(e.target.value) || 6))
              onChange({ maxProducts: n })
            }}
            className={`${inputCls} text-xs mt-1`}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Countdown (hours)</span>
          <input
            type="number"
            min="1"
            max="168"
            value={String((section as TimedDealSection).countdownHours || 3)}
            onChange={(e) => {
              const n = Math.max(1, Math.min(168, Number(e.target.value) || 3))
              onChange({ countdownHours: n })
            }}
            className={`${inputCls} text-xs mt-1`}
          />
        </label>
      </div>

      {/* Products */}
      <div className="border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs font-bold text-slate-600">Products from the catalogue</p>
          <button
            type="button"
            onClick={() => setOpenPicker(true)}
            className="inline-flex items-center gap-1 rounded bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <Plus className="h-3.5 w-3.5" /> Pick
          </button>
        </div>
        <div className="space-y-2">
          <PickChips
            ids={section.products || []}
            onRemove={(id) => onChange({ products: (section.products || []).filter((x) => x !== id) })}
          />
          {(section.products || []).length === 0 && (
            <p className="text-xs text-slate-400 italic">No products picked - section auto-picks discounted live products.</p>
          )}
        </div>
      </div>

      {key === "flash" && (
        <div className="border-t border-slate-100 pt-3">
          <DateTimeInput
            value={(section as FlashSection).endAt || ""}
            onChange={(v) => onChange({ endAt: v })}
            label="Countdown end date & time"
            hint="Leave blank for a rolling countdown. The section shows until this time, then hides."
          />
        </div>
      )}

      <ProductPicker
        open={openPicker}
        onClose={() => setOpenPicker(false)}
        selected={section.products || []}
        onChange={(ids) => onChange({ products: ids })}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Promo carousel editor (Image 2)
// ---------------------------------------------------------------------------
function PromoCarouselEditor({
  section,
  onChange,
}: {
  section: NonNullable<DealSectionsSettings["promoCarousel"]>
  onChange: (patch: Partial<NonNullable<DealSectionsSettings["promoCarousel"]>>) => void
}) {
  const [editing, setEditing] = useState<PromoSlide | null>(null)
  const [openPicker, setOpenPicker] = useState(false)
  const pickerTarget = useRef<string | null>(null)

  const slides = useMemo(() => [...(section.slides || [])].sort((a, b) => a.order - b.order), [section.slides])

  const upsertSlide = (slide: PromoSlide) => {
    const exists = slides.find((s) => s.id === slide.id)
    const next = exists
      ? (section.slides || []).map((s) => (s.id === slide.id ? { ...s, ...slide } : s))
      : [...(section.slides || []), { ...slide, order: (section.slides || []).length }]
    onChange({ slides: next })
    // Keep the editor OPEN while typing - the modal closes only via Done.
    setEditing(slide)
  }

  const addSlide = () => {
    setEditing({
      id: nextId(),
      heading: "",
      sub: "",
      description: "",
      image: "",
      link: "/marketplace/shop",
      products: [],
      ctaText: "Shop now",
      ctaLink: "",
      enabled: true,
      order: (section.slides || []).length,
      style: "image",
    })
  }

  const autoFillBest = async (slide: PromoSlide) => {
    try {
      const res = await fetch("/admin/marketplace/api?section=products&size=6&sort=clicks&status=active")
      const data = await res.json().catch(() => null)
      const ids = ((data?.products || []) as Array<{ id: string }>).map((p) => p.id).filter((id) => /^[0-9a-f-]{36}$/.test(id))
      if (ids.length > 0) upsertSlide({ ...slide, products: ids })
    } catch {
      // keep existing picks
    }
  }

  const removeSlide = (id: string) => {
    onChange({ slides: (section.slides || []).filter((s) => s.id !== id) })
  }

  const toggleSlide = (id: string) => {
    onChange({
      slides: (section.slides || []).map((s) => (s.id === id ? { ...s, enabled: s.enabled !== false } : s)),
    })
  }

  const moveSlide = (id: string, dir: 1 | -1) => {
    const list = [...(section.slides || [])].sort((a, b) => a.order - b.order)
    const i = list.findIndex((s) => s.id === id)
    if (i < 0) return
    const j = i + dir
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    list.forEach((s, k) => (s.order = k))
    onChange({ slides: list })
  }

  const openPickFor = (id: string | null) => {
    pickerTarget.current = id
    setOpenPicker(true)
  }

  const editSlide = (s: PromoSlide) => {
    pickerTarget.current = s.id
    setEditing(s)
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-white p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">Promotional banner carousel</p>
            <p className="text-[11px] text-slate-500">Image 2 — swipeable slides, each with its own heading, products and destination.</p>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <input
              type="checkbox"
              checked={section.enabled !== false}
              onChange={(e) => onChange({ enabled: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300"
            />
            Show on homepage
          </label>
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <label className="block">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Section heading</span>
            <input
              value={section.title}
              onChange={(e) => onChange({ title: e.target.value })}
              maxLength={60}
              className={`${inputCls} text-xs mt-1`}
            />
          </label>
          <label className="block">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">&ldquo;See all&rdquo; links to</span>
            <input
              value={section.link}
              onChange={(e) => onChange({ link: cleanBannerLink(e.target.value) || "" })}
              placeholder="/marketplace/shop or /marketplace/category/…"
              className={`${inputCls} text-xs mt-1`}
            />
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Autoplay</span>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 mt-1">
                <input
                  type="checkbox"
                  checked={section.autoplay !== false}
                  onChange={(e) => onChange({ autoplay: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Auto-slide
              </label>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Slide every (seconds)</span>
              <input
                type="number"
                min="2"
                max="30"
                value={String(section.intervalSec || 6)}
                onChange={(e) => onChange({ intervalSec: Math.max(2, Math.min(30, Number(e.target.value) || 6)) })}
                className={`${inputCls} text-xs mt-1`}
              />
            </label>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-bold text-slate-600">Slides</p>
          <button
            type="button"
            onClick={addSlide}
            className="inline-flex items-center gap-1 rounded bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <Plus className="h-3.5 w-3.5" /> Add slide
          </button>
        </div>
        {slides.length === 0 ? (
          <p className="text-xs text-slate-400 italic text-center py-4">No slides yet. Add a slide to show the carousel.</p>
        ) : (
          <div className="space-y-2">
            {slides.map((s) => (
              <div key={s.id} className="rounded-lg border border-slate-200 bg-white p-3 flex items-center gap-3 group">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 flex-1">
                  <input
                    type="checkbox"
                    checked={s.enabled !== false}
                    onChange={() => toggleSlide(s.id)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  {s.heading}
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => editSlide(s)}
                    className="rounded p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                    title="Edit slide"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSlide(s.id, -1)}
                    className="rounded p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                    disabled={slides[0]?.id === s.id}
                    title="Move up"
                  >
                    <span className="h-3 w-3 rotate-180">▲</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSlide(s.id, 1)}
                    className="rounded p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                    disabled={slides[slides.length - 1]?.id === s.id}
                    title="Move down"
                  >
                    <span className="h-3 w-3">▲</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSlide(s.id)}
                    className="rounded p-1.5 text-red-600 hover:bg-red-50"
                    title="Delete slide"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ProductPicker
        open={openPicker}
        onClose={() => setOpenPicker(false)}
        selected={editing ? editing.products : []}
        onChange={(ids) => {
          const target = pickerTarget.current || editing?.id
          if (!target) return
          const list = [...(section.slides || [])].map((s) =>
            s.id === target ? { ...s, products: ids } : s
          )
          onChange({ slides: list })
          if (editing && editing.id === target) setEditing({ ...editing, products: ids })
          pickerTarget.current = null
          setOpenPicker(false)
        }}
      />

      {editing && (
        <MarketModal open onClose={() => setEditing(null)} title="Edit slide" desc="Set the slide heading, image, destination and products.">
          <div className="space-y-3">
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Heading</span>
              <input
                value={editing.heading}
                onChange={(e) => upsertSlide({ ...editing, heading: e.target.value })}
                maxLength={60}
                className={`${inputCls} text-xs mt-1`}
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Sub-heading</span>
              <input
                value={editing.sub || ""}
                onChange={(e) => upsertSlide({ ...editing, sub: e.target.value || undefined })}
                maxLength={80}
                className={`${inputCls} text-xs mt-1`}
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Description</span>
              <input
                value={editing.description || ""}
                onChange={(e) => upsertSlide({ ...editing, description: e.target.value || undefined })}
                maxLength={160}
                className={`${inputCls} text-xs mt-1`}
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Banner image (paste URL or Upload)</span>
              <div className="mt-1">
                <ImageUploadField
                  value={editing.image}
                  onChange={(url) => upsertSlide({ ...editing, image: url })}
                  placeholder="https://... or Upload"
                />
              </div>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Slide links to</span>
              <input
                value={editing.link}
                onChange={(e) => upsertSlide({ ...editing, link: cleanBannerLink(e.target.value) || "" })}
                placeholder="/marketplace/category/… or https://…"
                className={`${inputCls} text-xs mt-1`}
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">CTA text</span>
              <input
                value={editing.ctaText}
                onChange={(e) => upsertSlide({ ...editing, ctaText: e.target.value })}
                maxLength={30}
                className={`${inputCls} text-xs mt-1`}
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">CTA links to</span>
              <input
                value={editing.ctaLink}
                onChange={(e) => upsertSlide({ ...editing, ctaLink: cleanBannerLink(e.target.value) || "" })}
                placeholder="/marketplace/product/… or https://…"
                className={`${inputCls} text-xs mt-1`}
              />
            </label>
          </div>
          <div className="mt-4 space-y-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Banner style</span>
                <select
                  value={editing.style || "image"}
                  onChange={(e) => upsertSlide({ ...editing, style: e.target.value, color: undefined })}
                  className={`${inputCls} text-xs mt-1`}
                >
                  <option value="image">Image banner (photo)</option>
                  <option value="red">Colour takeover - Red</option>
                  <option value="crimson">Colour takeover - Crimson</option>
                  <option value="pink">Colour takeover - Pink</option>
                  <option value="blue">Colour takeover - Blue</option>
                  <option value="green">Colour takeover - Green</option>
                  <option value="navy">Colour takeover - Navy</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Custom banner colour (optional)</span>
                <input
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(editing.color || "") ? editing.color! : "#E11D2E"}
                  onChange={(e) => upsertSlide({ ...editing, color: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-slate-200 bg-white"
                />
              </label>
            </div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500">{editing.products.length} product(s) picked for this slide</p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => autoFillBest(editing)}
                  className="rounded border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Auto-fill best products
                </button>
                <button
                  type="button"
                  onClick={() => { pickerTarget.current = editing.id; setOpenPicker(true) }}
                  className={marketBtnDarkCls + " px-3 py-1.5 text-xs font-bold"}
                >
                Change products
                </button>
              </div>
            </div>
            <PickChips
              ids={editing.products}
              onRemove={(id) => upsertSlide({ ...editing, products: editing.products.filter((x) => x !== id) })}
            />
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className={marketBtnPrimaryCls + " px-4 py-2 text-xs font-bold"}
              >
                Done
              </button>
            </div>
          </div>
        </MarketModal>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Image field: paste a URL OR upload a file (same /api/upload pipeline as the
// Banners tab) — the user asked for both on every banner input.
// ---------------------------------------------------------------------------
function ImageUploadField({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (url: string) => void
  placeholder?: string
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState("")
  const upload = async (file: File) => {
    setBusy(true)
    setErr("")
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/upload", { method: "POST", body: fd })
      const data = await res.json().catch(() => null)
      const url = String(data?.url || data?.path || "")
      if (!res.ok || !url) throw new Error(data?.error || "Upload failed")
      onChange(url)
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed")
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <div className="flex gap-1.5">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder={placeholder || "Paste image URL, or Upload"}
          className={`${inputCls} text-xs`}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          {busy ? "Uploading..." : "Upload"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ""
            if (f) void upload(f)
          }}
        />
      </div>
      {err && <p className="mt-1 text-[11px] text-red-600">{err}</p>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Occasion tiles editor (Image 1) - the holiday/gifting tiles rail on the
// homepage. Per tile: show/hide, eyebrow, title, sub, gradient colours,
// layout, destination link and pinned product photos.
// ---------------------------------------------------------------------------
function OccasionTilesEditor({
  occasion,
  onChange,
}: {
  occasion: NonNullable<DealSectionsSettings["occasion"]>
  onChange: (patch: Partial<NonNullable<DealSectionsSettings["occasion"]>>) => void
}) {
  const [openKey, setOpenKey] = useState<string>(OCCASION_TILE_META[0]?.key || "")
  const tiles = occasion.tiles || {}
  const links = occasion.links || {}

  const setTile = (key: string, patch: Partial<OccasionTileOverride>) => {
    const cur = { ...(tiles[key] || {}) }
    const next = { ...cur, ...patch }
    for (const k of Object.keys(next) as Array<keyof OccasionTileOverride>) {
      const v = next[k]
      if (v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) delete next[k]
    }
    const out = { ...tiles }
    if (Object.keys(next).length === 0) delete out[key]
    else out[key] = next
    onChange({ tiles: out })
  }
  const setLink = (key: string, raw: string) => {
    const out = { ...links }
    const v = raw.trim().slice(0, 500)
    if (v) out[key] = v
    else delete out[key]
    onChange({ links: out })
  }
  const setImages = (key: string, imgs: string[]) => setTile(key, { images: imgs.filter(Boolean).slice(0, 4) })

  return (
    <div className="rounded-xl border bg-white p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <LayoutGrid className="h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="text-sm font-semibold text-slate-900">Occasion tiles — Shop gifts by category</p>
            <p className="text-[11px] text-slate-500">
              Image 1 — the swipeable holiday tiles. Edit every card: text, colours, product photos, link, or hide it. Photos left empty pull live products automatically.
            </p>
          </div>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-xs font-semibold text-slate-600">
          <input
            type="checkbox"
            checked={occasion.enabled !== false}
            onChange={(e) => onChange({ enabled: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300"
          />
          Show on homepage
        </label>
      </div>

      <div className="space-y-2">
        {OCCASION_TILE_META.map((meta) => {
          const t = tiles[meta.key] || {}
          const open = openKey === meta.key
          const hidden = t.enabled === false
          return (
            <div key={meta.key} className={`rounded-lg border ${hidden ? "border-slate-200 bg-slate-50/60" : "border-slate-200"} overflow-hidden`}>
              <button
                type="button"
                onClick={() => setOpenKey(open ? "" : meta.key)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-6 w-6 shrink-0 rounded"
                    style={{ background: `linear-gradient(160deg, ${t.bg1 || meta.fallbackB1} 0%, ${t.bg2 || meta.fallbackB2} 100%)` }}
                  />
                  <span className="truncate text-xs font-bold text-slate-800">{t.title || meta.label}</span>
                  {hidden && <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">Hidden</span>}
                </span>
                <ChevronRight className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-90" : ""}`} />
              </button>
              {open && (
                <div className="space-y-2.5 border-t border-slate-100 bg-white px-3 pb-3 pt-2.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                    <input
                      type="checkbox"
                      checked={t.enabled !== false}
                      onChange={(e) => setTile(meta.key, { enabled: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Show this tile
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Eyebrow (small line above title)</span>
                      <input
                        value={t.eyebrow ?? ""}
                        onChange={(e) => setTile(meta.key, { eyebrow: e.target.value })}
                        placeholder="e.g. Shop gifts by category"
                        maxLength={60}
                        className={`${inputCls} text-xs mt-1`}
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Title</span>
                      <input
                        value={t.title ?? ""}
                        onChange={(e) => setTile(meta.key, { title: e.target.value })}
                        placeholder={meta.label}
                        maxLength={60}
                        className={`${inputCls} text-xs mt-1`}
                      />
                    </label>
                  </div>
                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Sub-line (optional)</span>
                    <input
                      value={t.sub ?? ""}
                      onChange={(e) => setTile(meta.key, { sub: e.target.value })}
                      maxLength={80}
                      className={`${inputCls} text-xs mt-1`}
                    />
                  </label>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Heading colour (from)</span>
                      <input
                        type="color"
                        value={t.bg1 || meta.fallbackB1}
                        onChange={(e) => setTile(meta.key, { bg1: e.target.value })}
                        className="h-8 w-full mt-1 rounded border border-slate-200 bg-white"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Heading colour (to)</span>
                      <input
                        type="color"
                        value={t.bg2 || meta.fallbackB2}
                        onChange={(e) => setTile(meta.key, { bg2: e.target.value })}
                        className="h-8 w-full mt-1 rounded border border-slate-200 bg-white"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Photo layout</span>
                      <select
                        value={t.layout || ""}
                        onChange={(e) => setTile(meta.key, { layout: (e.target.value || undefined) as OccasionTileOverride["layout"] })}
                        className={`${inputCls} text-xs mt-1`}
                      >
                        <option value="">Default (one big photo)</option>
                        <option value="hero">Hero photo</option>
                        <option value="grid">2×2 photo grid</option>
                      </select>
                    </label>
                  </div>
                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Card links to</span>
                    <input
                      value={links[meta.key] ?? ""}
                      onChange={(e) => setLink(meta.key, e.target.value)}
                      placeholder={meta.fallbackLink}
                      className={`${inputCls} text-xs mt-1`}
                    />
                  </label>
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Product photos (up to 4 — empty = live catalogue photos)
                      </span>
                      {(t.images || []).length < 4 && (
                        <button
                          type="button"
                          onClick={() => setImages(meta.key, [...(t.images || []), ""])}
                          className="text-[11px] font-bold text-amber-600 hover:text-amber-700"
                        >
                          + Add photo
                        </button>
                      )}
                    </div>
                    <div className="mt-1 space-y-1.5">
                      {(t.images || []).map((img, i) => (
                        <div key={i} className="flex items-center gap-1.5">
                          <ImageUploadField
                            value={img}
                            onChange={(url) => setImages(meta.key, (t.images || []).map((x, j) => (j === i ? url : x)))}
                            placeholder="https://... product photo"
                          />
                          <button
                            type="button"
                            aria-label="Remove photo"
                            onClick={() => setImages(meta.key, (t.images || []).filter((_, j) => j !== i))}
                            className="shrink-0 rounded p-1 text-slate-400 hover:text-red-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                      {(t.images || []).length === 0 && (
                        <p className="text-[11px] text-slate-400 italic">Using automatic product photos from the live catalogue.</p>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const outTiles = { ...tiles }
                        delete outTiles[meta.key]
                        const outLinks = { ...links }
                        delete outLinks[meta.key]
                        onChange({ tiles: outTiles, links: outLinks })
                      }}
                      className="rounded border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-red-600"
                    >
                      Reset this tile to default
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
export function MarketplacePromotionalSectionsTab() {
  const [banners, setBanners] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/admin/marketplace/api?section=banners")
      const data = await res.json().catch(() => null)
      if (res.ok && data?.banners) setBanners(data.banners)
    } catch {
      // keep defaults
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const deal = (banners?.deal_sections || {}) as Partial<DealSectionsSettings>
  const flash = (deal.flash || {}) as FlashSection
  const lightning = (deal.lightning || {}) as TimedDealSection
  const clearance = (deal.clearance || {}) as TimedDealSection
  const carousel = (deal.promoCarousel || { enabled: true, title: "Shop gifts by category", link: "/marketplace/shop", autoplay: true, intervalSec: 6, slides: [] })
  const occasion = (deal.occasion || { enabled: true, links: {}, tiles: {} }) as NonNullable<DealSectionsSettings["occasion"]>

  const save = async () => {
    setSaving(true)
    try {
      const res = await fetch("/admin/marketplace/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "banners-save", banners } as never),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error || "Save failed")
      setNotice("Saved — live on the storefront instantly")
      setTimeout(() => setNotice(""), 3000)
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Save failed")
      setTimeout(() => setNotice(""), 4000)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <MarketLoading label="Loading promotional sections…" />

  const noticeEl = notice ? (
    <div className="mb-3 flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
      <span className="h-3.5 w-3.5 shrink-0">✓</span> {notice}
    </div>
  ) : null

  const mergeFlash = (p: Partial<FlashSection>) =>
    setBanners((b: any) => ({
      ...b,
      deal_sections: { ...(b.deal_sections || {}), flash: { ...(b.deal_sections?.flash || {}), ...p } },
    }))
  const mergeLightning = (p: Partial<TimedDealSection>) =>
    setBanners((b: any) => ({
      ...b,
      deal_sections: { ...(b.deal_sections || {}), lightning: { ...(b.deal_sections?.lightning || {}), ...p } },
    }))
  const mergeClearance = (p: Partial<TimedDealSection>) =>
    setBanners((b: any) => ({
      ...b,
      deal_sections: { ...(b.deal_sections || {}), clearance: { ...(b.deal_sections?.clearance || {}), ...p } },
    }))
  const mergeCarousel = (p: any) =>
    setBanners((b: any) => ({
      ...b,
      deal_sections: { ...(b.deal_sections || {}), promoCarousel: { ...(b.deal_sections?.promoCarousel || {}), ...p } },
    }))
  const mergeOccasion = (p: Partial<NonNullable<DealSectionsSettings["occasion"]>>) =>
    setBanners((b: any) => ({
      ...b,
      deal_sections: {
        ...(b.deal_sections || {}),
        occasion: { enabled: true, links: {}, tiles: {}, ...(b.deal_sections?.occasion || {}), ...p },
      },
    }))

  return (
    <div className="w-full space-y-3">
      <MarketPageBar
        icon={LayoutGrid}
        title="Promotional sections"
        desc="Flash sales, banner carousel, lightning &amp; clearance deals, and the Christmas countdown. Changes publish instantly."
        badge={<MarketBadge tone="amber" dot pulse>Homepage management</MarketBadge>}
        actions={
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className={cn(marketBtnPrimaryCls, "px-5 py-2.5 font-extrabold")}
          >
            {saving ? <Save className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? "Saving…" : "Save changes"}
          </button>
        }
      />
      {noticeEl}

      {/* 1 Flash sales */}
      <TimedSectionEditor
        key="flash"
        label="Flash Sales"
        icon={Flame}
        hint="Crimson takeover band with a rolling countdown and deal cards."
        section={flash}
        onChange={mergeFlash}
      />

      {/* 2 Promotional carousel */}
      <PromoCarouselEditor section={carousel} onChange={mergeCarousel} />

      {/* 2b Occasion tiles (holiday / gifting rail) */}
      <OccasionTilesEditor occasion={occasion} onChange={mergeOccasion} />

      {/* 3 Lightning / Clearance */}
      <div className="grid gap-3 sm:grid-cols-2">
        <TimedSectionEditor
          key="lightning"
          label="Lightning Deals"
          icon={Zap}
          hint="Left panel — countdown deals with a progress bar."
          section={lightning}
          onChange={mergeLightning}
        />
        <TimedSectionEditor
          key="clearance"
          label="Clearance Deals"
          icon={Clock}
          hint="Right panel — limited-stock deals."
          section={clearance}
          onChange={mergeClearance}
        />
      </div>

      {/* 4 Christmas flash sale countdown */}
      <div className="rounded-xl border bg-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Settings2 className="h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Christmas Flash Sale countdown</p>
              <p className="text-[11px] text-slate-500">Image 4 — set the campaign window, pause or hide without losing settings.</p>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <input
              type="checkbox"
              checked={(banners.flash_enabled !== false) && !(banners.flash_hide)}
              onChange={(e) => setBanners((b: any) => ({ ...b, flash_hide: !e.target.checked, flash_enabled: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300"
            />
            Active on homepage
          </label>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="block">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Badge text</span>
            <input
              value={banners.flash_badge || "Flash Sale"}
              onChange={(e) => setBanners((b: any) => ({ ...b, flash_badge: e.target.value.trim() || "Flash Sale" }))}
              maxLength={40}
              className={`${inputCls} text-xs mt-1`}
            />
          </label>
          <label className="block">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Heading</span>
            <input
              value={banners.flash_title || "Christmas Flash Sale - Up to 50% Off"}
              onChange={(e) => setBanners((b: any) => ({ ...b, flash_title: e.target.value.trim() }))}
              maxLength={80}
              className={`${inputCls} text-xs mt-1`}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Subtitle / announcement</span>
            <input
              value={banners.flash_subtitle || "Hurry — discounted stock goes fast"}
              onChange={(e) => setBanners((b: any) => ({ ...b, flash_subtitle: e.target.value.trim() }))}
              maxLength={140}
              className={`${inputCls} text-xs mt-1`}
            />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <DateTimeInput
            value={banners.flash_start_at || ""}
            onChange={(v) => setBanners((b: any) => ({ ...b, flash_start_at: v }))}
            label="Campaign starts at"
            hint="Section stays hidden until this time. Blank = starts now."
          />
          <DateTimeInput
            value={banners.flash_end_at || ""}
            onChange={(v) => setBanners((b: any) => ({ ...b, flash_end_at: v }))}
            label="Campaign ends at"
            hint="Countdown runs to this time, then the section expires/hides."
          />
        </div>
        <p className="text-[11px] text-slate-500">
          The countdown shows days, hours, minutes and seconds to the end time. Negative values are never shown — after expiry the section follows its expiry behaviour (hide).
        </p>
      </div>
    </div>
  )
}
