"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Banknote, ShoppingBag, MousePointerClick, BadgePercent, BadgeCheck, TrendingUp,
  Loader2, Crown, Plus, Plug, ImagePlus, CreditCard, ArrowRight, Filter,
  Store, ExternalLink, Package, Activity, type LucideIcon,
} from "lucide-react"
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  BarChart, Bar, PieChart, Pie, Cell,
} from "recharts"
import { createClient } from "@/lib/supabase/client"
import { marketBtnPrimaryCls, MarketBadge } from "@/components/admin/marketplace-ui"

interface Analytics {
  totals: {
    revenueUsd: number
    revenueNgn: number
    orders: number
    paid: number
    avgOrder: number
    couponGiven: number
    couponUses: number
    clicks: number
    conversions: number
    vendors: number
    clickToOrder: number
  }
  series: Array<{ date: string; label: string; revenue: number; orders: number }>
  statuses: Array<{ status: string; count: number }>
  topRevenue: Array<{ id: string; name: string; qty: number; revenue: number }>
  topClicked: Array<{ id: string; name: string; clicks: number; conversions: number }>
  categories: Array<{ slug: string; count: number }>
  topCoupons: Array<{ code: string; uses: number; max_uses: number }>
}

interface Overview {
  total: number
  active: number
  featured: number
  clicks: number
  conversions: number
  vendors: number
  pagePublished: boolean
}

interface RecentOrder {
  id: string
  email: string | null
  total_usd: number | null
  total_ngn: number | null
  status: string | null
  created_at: string
}

const STATUS_COLORS = ["#10B981", "#F59E0B", "#3B82F6", "#8B5CF6", "#EF4444", "#64748B"]
const DONUT_COLORS = ["#0F172A", "#F59E0B", "#10B981", "#3B82F6", "#8B5CF6", "#EC4899", "#14B8A6", "#EF4444"]

const cardCls = "bg-white border border-slate-200/80 rounded-2xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"

function Spark({ data, color }: { data: number[]; color: string }) {
  if (data.length < 2) return null
  return (
    <div className="h-9 -mb-1 mt-1">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data.map((v, i) => ({ i, v }))} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={`mkSpark-${color.replace("#", "")}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} fill={`url(#mkSpark-${color.replace("#", "")})`} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

interface WeekStat {
  pct: number | null
  current: number
  prev: number
}

/** % change of the last 7 days vs the previous 7 (null when no baseline). */
function weekDelta(series: Array<{ revenue: number; orders: number }>, key: "revenue" | "orders"): WeekStat | null {
  if (series.length < 14) return null
  const current = series.slice(-7).reduce((s, d) => s + d[key], 0)
  const prev = series.slice(-14, -7).reduce((s, d) => s + d[key], 0)
  if (prev <= 0) return { pct: current > 0 ? 100 : null, current, prev }
  return { pct: Math.round(((current - prev) / prev) * 1000) / 10, current, prev }
}

function Delta({ stat, unit }: { stat: WeekStat | null; unit: string }) {
  if (!stat || stat.pct === null || !Number.isFinite(stat.pct)) {
    return (
      <span title="Needs 14+ days of sales history" className="inline-flex items-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-slate-400">
        -
      </span>
    )
  }
  // No activity in the last 7 days is not a "-100%" crash - say it plainly.
  if (stat.current === 0) {
    return (
      <span
        title={`No ${unit} in the last 7 days - the previous 7 days had ${stat.prev}`}
        className="inline-flex items-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-slate-500"
      >
        0 this week
      </span>
    )
  }
  const up = stat.pct >= 0
  return (
    <span
      title={`Last 7 days vs the previous 7 days (${stat.current} vs ${stat.prev})`}
      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${up ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"}`}
    >
      <TrendingUp className={`h-3 w-3 ${up ? "" : "rotate-180"}`} />
      {up ? "+" : ""}
      {stat.pct.toFixed(1)}%
    </span>
  )
}

function Kpi({
  label,
  value,
  sub,
  icon: Icon,
  tint,
  spark,
  sparkColor,
  delta,
  href,
}: {
  label: string
  value: string
  sub: string
  icon: LucideIcon
  tint: string
  spark?: number[]
  sparkColor?: string
  delta?: WeekStat | null
  href?: string
}) {
  const inner = (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${tint}`}>
          <Icon className="h-4 w-4" />
        </div>
        {delta !== undefined && <Delta stat={delta} unit={label.toLowerCase()} />}
      </div>
      <div className="mt-2.5 text-[26px] font-extrabold leading-none tabular-nums tracking-tight text-slate-900">{value}</div>
      <div className="mt-1 text-xs font-bold text-slate-600">{label}</div>
      <div className="mt-0.5 text-[11px] text-slate-400">{sub}</div>
      {spark && sparkColor && <Spark data={spark} color={sparkColor} />}
    </>
  )
  if (href) {
    return (
      <a href={href} className={`${cardCls} block transition-all hover:-translate-y-px hover:border-amber-200 hover:shadow-md`}>
        {inner}
      </a>
    )
  }
  return <div className={`${cardCls} transition-all hover:shadow-md hover:-translate-y-px`}>{inner}</div>
}

function ChartTip({ active, payload, label, money }: { active?: boolean; payload?: Array<{ value?: number | string }>; label?: string; money?: boolean }) {
  if (!active || !payload?.length) return null
  const v = Number(payload[0]?.value) || 0
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
      <p className="text-[11px] font-bold text-slate-400">{label}</p>
      <p className="text-sm font-extrabold tabular-nums text-slate-900">{money ? `$${v.toFixed(2)}` : v}</p>
    </div>
  )
}

function timeAgo(iso: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ""
  const s = Math.max(0, Math.round((Date.now() - t) / 1000))
  if (s < 60) return "just now"
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.round(h / 24)}d ago`
}

const ORDER_TONES: Record<string, string> = {
  pending: "bg-slate-100 text-slate-600",
  paid: "bg-blue-50 text-blue-600",
  fulfilled: "bg-violet-50 text-violet-600",
  delivered: "bg-emerald-50 text-emerald-600",
  cancelled: "bg-red-50 text-red-600",
}

export function MarketplaceDashboardTab() {
  const [data, setData] = useState<Analytics | null>(null)
  const [overview, setOverview] = useState<Overview | null>(null)
  const [recent, setRecent] = useState<RecentOrder[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const [r, ov, ord] = await Promise.all([
      fetch("/admin/marketplace/api?section=analytics", { cache: "no-store" })
        .then((x) => x.json())
        .catch(() => null),
      fetch("/admin/marketplace/api?section=overview", { cache: "no-store" })
        .then((x) => x.json())
        .catch(() => null),
      fetch("/admin/marketplace/api?section=orders&limit=6", { cache: "no-store" })
        .then((x) => x.json())
        .catch(() => null),
    ])
    if (r?.analytics) setData(r.analytics as Analytics)
    if (ov?.overview) setOverview(ov.overview as Overview)
    if (Array.isArray(ord?.orders)) setRecent((ord.orders as RecentOrder[]).slice(0, 6))
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
    const supabase = createClient()
    const ch = supabase
      .channel(`admin_market_dash_${Date.now()}_${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "marketplace_orders" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "affiliate_products" }, () => load())
      .subscribe()
    const poll = setInterval(load, 30000)
    const onFocus = () => load()
    window.addEventListener("focus", onFocus)
    return () => {
      clearInterval(poll)
      window.removeEventListener("focus", onFocus)
      supabase.removeChannel(ch)
    }
  }, [load])

  const maxCat = useMemo(() => Math.max(1, ...(data?.categories.map((c) => c.count) || [1])), [data])
  const today = useMemo(
    () => new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }),
    []
  )

  // Greeting + date + LIVE + CTAs - the "Welcome Back" header from the
  // reference dashboards. Renders immediately so the page never shows a
  // bare loader.
  const greeting = (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h1 className="m-0 text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
            Welcome back <span aria-hidden>👋</span>
          </h1>
          <span className="inline-flex items-center gap-1 rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-bold text-white">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
            </span>
            LIVE
          </span>
        </div>
        <p className="mt-0.5 text-[13px] text-slate-500">{today} · TechPivo Market</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/marketplace"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98]"
        >
          <ExternalLink className="h-4 w-4" /> View store
        </Link>
        <Link href="/admin/marketplace?section=products" className={marketBtnPrimaryCls + " px-3 py-2"}>
          <Plus className="h-4 w-4" /> New product
        </Link>
      </div>
    </div>
  )

  if (loading) {
    return (
      <div className="space-y-3 sm:space-y-4">
        {greeting}
        <div className="flex min-h-[30vh] items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-amber-600" />
          <span className="ml-2 text-sm text-slate-500">Loading marketplace analytics.</span>
        </div>
      </div>
    )
  }

  const t = data?.totals
  const hasOrders = (t?.orders || 0) > 0
  const series = data?.series || []
  const revSpark = series.map((d) => d.revenue)
  const ordSpark = series.map((d) => d.orders)
  const revDelta = weekDelta(series, "revenue")
  const ordDelta = weekDelta(series, "orders")
  const last7 = series.slice(-7)

  const clicks = t?.clicks || 0
  const conversions = t?.conversions || 0
  const paidCount = t?.paid || 0
  const funnelSteps = [
    { label: "Clicks", value: clicks, pct: 100, bar: "bg-violet-500" },
    { label: "Conversions", value: conversions, pct: clicks > 0 ? Math.min(100, (conversions / clicks) * 100) : 0, bar: "bg-sky-500" },
    { label: "Paid orders", value: paidCount, pct: clicks > 0 ? Math.min(100, (paidCount / clicks) * 100) : 0, bar: "bg-emerald-500" },
  ]

  const quickActions = [
    { href: "/admin/marketplace?section=products", icon: Plus, label: "New product", desc: "Add to catalog" },
    { href: "/admin/marketplace?section=cj", icon: Plug, label: "Import CJ", desc: "Sync supplier" },
    { href: "/admin/marketplace?section=promotions", icon: BadgePercent, label: "New coupon", desc: "Boost sales" },
    { href: "/admin/marketplace?section=banners", icon: ImagePlus, label: "Edit banners", desc: "Hero & flash" },
    { href: "/admin/marketplace?section=payments", icon: CreditCard, label: "Payout keys", desc: "Gateway mode" },
    { href: "/admin/marketplace?section=orders", icon: ShoppingBag, label: "Orders", desc: "Fulfil & track" },
  ]

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* 1 - Welcome header */}
      {greeting}

      {/* 2 - Store hero + orders-this-week card (ref: promo hero + Product Sold) */}
      <div className="grid gap-2.5 sm:gap-3 lg:grid-cols-3">
        <div className="relative overflow-hidden rounded-2xl bg-slate-950 text-white shadow-[0_18px_45px_-20px_rgba(15,23,42,0.7)] ring-1 ring-white/10 lg:col-span-2">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(520px 220px at 88% -10%, rgba(245,158,11,0.35), transparent 60%), radial-gradient(420px 220px at 8% 110%, rgba(59,130,246,0.22), transparent 60%), linear-gradient(120deg, #020617 0%, #0F172A 55%, #1C1206 100%)",
            }}
          />
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.14]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)",
              backgroundSize: "28px 28px",
              maskImage: "radial-gradient(ellipse at 70% 0%, black 30%, transparent 75%)",
            }}
          />
          <div className="relative flex h-full flex-col justify-between gap-4 p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F59E0B] shadow-lg shadow-amber-500/30">
                <Store className="h-5 w-5 text-[#0F172A]" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">Revenue · last 30 days</p>
                <p className="mt-1 text-3xl font-extrabold tabular-nums leading-none sm:text-4xl">
                  ${(t?.revenueUsd || 0).toLocaleString()}
                  <span className="ml-2 align-middle text-sm font-semibold text-slate-300">≈ ₦{(t?.revenueNgn || 0).toLocaleString()}</span>
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { k: "Paid orders", v: String(t?.paid || 0) },
                { k: "Avg order", v: `$${t?.avgOrder || 0}` },
                { k: "Live products", v: String(overview?.active ?? 0) },
                { k: "Conversion", v: `${t?.clickToOrder || 0}%` },
              ].map((s) => (
                <div key={s.k} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{s.k}</p>
                  <p className="mt-0.5 text-lg font-extrabold tabular-nums">{s.v}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/admin/marketplace?section=orders" className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-sm font-bold text-slate-900 transition-transform hover:-translate-y-px">
                <ShoppingBag className="h-4 w-4" /> Manage orders
              </Link>
              <Link href="/admin/marketplace?section=promotions" className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 px-3.5 py-2 text-sm font-semibold transition-colors hover:bg-white/10">
                <BadgePercent className="h-4 w-4" /> Run a promotion
              </Link>
              <MarketBadge tone="amber" dot pulse>
                {overview?.clicks ?? 0} clicks · {overview?.conversions ?? 0} conversions
              </MarketBadge>
            </div>
          </div>
        </div>

        {/* Orders this week - the "Product Sold" weekly card */}
        <div className={cardCls}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Activity className="h-4 w-4 text-[#F59E0B]" /> Orders this week
              </p>
              <p className="text-xs text-slate-500">Last 7 days vs the week before</p>
            </div>
            <Delta stat={ordDelta} unit="orders" />
          </div>
          <p className="mt-2 text-3xl font-extrabold tabular-nums leading-none text-slate-900">
            {ordDelta?.current ?? last7.reduce((s, d) => s + d.orders, 0)}
            <span className="ml-1.5 text-xs font-semibold text-slate-400">orders</span>
          </p>
          <div className="mt-2 h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={last7.length > 0 ? last7 : series.slice(-14)} margin={{ top: 6, right: 4, left: -22, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 9, fill: "#94A3B8" }} tickLine={false} axisLine={{ stroke: "#E2E8F0" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 9, fill: "#94A3B8" }} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTip />} cursor={{ fill: "#F8FAFC" }} />
                <Bar dataKey="orders" fill="#0F172A" radius={[5, 5, 0, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 3 - KPI row */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Kpi label="Revenue (paid)" value={`$${(t?.revenueUsd || 0).toLocaleString()}`} sub={`₦${(t?.revenueNgn || 0).toLocaleString()} collected`} icon={Banknote} tint="text-emerald-600 bg-emerald-50" spark={revSpark} sparkColor="#10B981" delta={revDelta} href="/admin/marketplace?section=orders" />
        <Kpi label="Paid orders" value={String(t?.paid || 0)} sub={`${t?.orders || 0} orders total · avg $${t?.avgOrder || 0}`} icon={ShoppingBag} tint="text-blue-600 bg-blue-50" spark={ordSpark} sparkColor="#3B82F6" delta={ordDelta} href="/admin/marketplace?section=orders" />
        <Kpi label="Product clicks" value={(t?.clicks || 0).toLocaleString()} sub={`${t?.clickToOrder || 0}% click → paid`} icon={MousePointerClick} tint="text-violet-600 bg-violet-50" href="/admin/marketplace?section=products" />
        <Kpi label="Coupon savings" value={`$${t?.couponGiven || 0}`} sub={`${t?.couponUses || 0} orders used a code`} icon={BadgePercent} tint="text-amber-600 bg-amber-50" href="/admin/marketplace?section=promotions" />
        <Kpi label="Vendors" value={String(t?.vendors || 0)} sub="Supplier programs live" icon={Package} tint="text-sky-600 bg-sky-50" href="/admin/marketplace?section=cj" />
      </div>

      {!hasOrders && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          No orders yet - charts fill in live as shoppers buy. Share the store link to get the first sale.
        </div>
      )}

      {/* 4 - Revenue chart + category donut (ref: big chart + Categories donut) */}
      <div className="grid gap-2.5 sm:gap-3 lg:grid-cols-5">
        <div className={cardCls + " lg:col-span-3"}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-slate-900">Revenue - last 30 days</p>
              <p className="text-xs text-slate-500">Paid, fulfilled &amp; delivered orders (USD)</p>
            </div>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="h-56 sm:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="mkRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94A3B8" }} interval={4} tickLine={false} axisLine={{ stroke: "#E2E8F0" }} />
                <YAxis tick={{ fontSize: 10, fill: "#94A3B8" }} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTip money />} cursor={{ stroke: "#CBD5E1", strokeDasharray: "4 4" }} />
                <Area type="monotone" dataKey="revenue" stroke="#10B981" strokeWidth={2.5} fill="url(#mkRev)" dot={false} activeDot={{ r: 4, fill: "#10B981", stroke: "#fff", strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className={cardCls + " lg:col-span-2"}>
          <p className="text-sm font-bold text-slate-900">Catalog by department</p>
          <p className="mb-1 text-xs text-slate-500">Where your live products sit</p>
          {(data?.categories.length || 0) > 0 ? (
            <>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data?.categories} dataKey="count" nameKey="slug" innerRadius={46} outerRadius={72} paddingAngle={2}>
                      {(data?.categories || []).map((_, i) => (
                        <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {(data?.categories || []).slice(0, 6).map((c, i) => (
                  <span key={c.slug} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: DONUT_COLORS[i % DONUT_COLORS.length] }} />
                    {c.slug.replace(/-/g, " ")} · {((c.count / maxCat) * 100).toFixed(1)}%
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="py-10 text-center text-xs text-slate-400">No products yet</p>
          )}
        </div>
      </div>

      {/* 5 - Top selling products table + recent activity feed */}
      <div className="grid gap-2.5 sm:gap-3 lg:grid-cols-5">
        <div className={cardCls + " lg:col-span-3"}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Crown className="h-4 w-4 text-amber-500" /> Top selling products
              </p>
              <p className="text-xs text-slate-500">Revenue from paid order items</p>
            </div>
            <Link href="/admin/marketplace?section=orders" className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 hover:text-amber-700">
              See all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {(data?.topRevenue.length || 0) > 0 ? (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-2 pr-2 font-semibold">Product</th>
                    <th className="py-2 pr-2 text-right font-semibold">Sold</th>
                    <th className="py-2 text-right font-semibold">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.topRevenue || []).slice(0, 8).map((p, i) => (
                    <tr key={p.id} className="border-b border-slate-50 last:border-0">
                      <td className="max-w-0 py-2.5 pr-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-extrabold text-slate-500">{i + 1}</span>
                          <span className="truncate font-bold text-slate-800">{p.name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-2 text-right tabular-nums text-slate-600">{p.qty}</td>
                      <td className="py-2.5 text-right font-extrabold tabular-nums text-emerald-600">${p.revenue.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-10 text-center text-xs text-slate-400">Sales will rank here</p>
          )}
        </div>

        <div className={cardCls + " lg:col-span-2"}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Activity className="h-4 w-4 text-blue-500" /> Recent orders
              </p>
              <p className="text-xs text-slate-500">Live store activity</p>
            </div>
            <Link href="/admin/marketplace?section=orders" className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 hover:text-amber-700">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recent.length > 0 ? (
            <ul className="mt-2 space-y-2">
              {recent.map((o) => (
                <li key={o.id} className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-slate-500 shadow-sm">
                    <ShoppingBag className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-slate-800">{o.email || "Guest checkout"}</p>
                    <p className="text-[11px] text-slate-400">
                      {(o.status || "pending").toUpperCase()} · {timeAgo(o.created_at)}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-extrabold tabular-nums text-slate-900">
                    ${Number(o.total_usd || 0).toFixed(2)}
                  </span>
                  <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${ORDER_TONES[o.status || "pending"] || ORDER_TONES.pending}`}>
                    {o.status || "pending"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-10 text-center text-xs text-slate-400">Orders land here in real time</p>
          )}
        </div>
      </div>

      {/* 6 - Funnel + quick actions */}
      <div className="grid gap-2.5 sm:gap-3 lg:grid-cols-5">
        <div className={cardCls + " lg:col-span-3"}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Filter className="h-4 w-4 text-violet-500" /> Sales funnel
              </p>
              <p className="text-xs text-slate-500">Clicks → conversions → paid, all time</p>
            </div>
            <Link href="/admin/marketplace?section=orders" className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 hover:text-amber-700">
              Orders <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-3 space-y-3">
            {funnelSteps.map((s) => (
              <div key={s.label}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700">{s.label}</span>
                  <span className="font-extrabold tabular-nums text-slate-900">{s.value.toLocaleString()}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${s.bar} transition-all`} style={{ width: `${Math.max(s.value > 0 ? 4 : 0, Math.round(s.pct))}%` }} />
                </div>
              </div>
            ))}
          </div>
          {clicks === 0 && (
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              No shopper activity yet - share the store link and clicks will flow in here live.
            </p>
          )}
        </div>
        <div className={cardCls + " lg:col-span-2"}>
          <p className="text-sm font-bold text-slate-900">Quick actions</p>
          <p className="mb-2 text-xs text-slate-500">Jump to the task that moves sales</p>
          <div className="grid grid-cols-1 gap-1.5 min-[420px]:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {quickActions.map((a) => (
              <Link
                key={a.label}
                href={a.href}
                className="group flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5 transition-all hover:border-amber-300 hover:bg-amber-50/60 active:scale-[0.99]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 shadow-sm transition-colors group-hover:text-amber-600">
                  <a.icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-xs font-bold text-slate-800">{a.label}</span>
                  <span className="block truncate text-[11px] text-slate-400">{a.desc}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* 7 - Status pie + most clicked + coupons + conversion snapshot */}
      <div className="grid gap-2.5 sm:gap-3 md:grid-cols-2 lg:grid-cols-4">
        <div className={cardCls}>
          <p className="text-sm font-bold text-slate-900">Orders by status</p>
          <p className="mb-1 text-xs text-slate-500">Fulfillment pipeline</p>
          {(data?.statuses.length || 0) > 0 ? (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data?.statuses} dataKey="count" nameKey="status" innerRadius={48} outerRadius={74} paddingAngle={2}>
                    {(data?.statuses || []).map((_, i) => (
                      <Cell key={i} fill={STATUS_COLORS[i % STATUS_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-10 text-center text-xs text-slate-400">No orders yet</p>
          )}
          <div className="mt-1 flex flex-wrap gap-2">
            {(data?.statuses || []).map((s, i) => (
              <span key={s.status} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLORS[i % STATUS_COLORS.length] }} />
                {s.status} · {s.count}
              </span>
            ))}
          </div>
        </div>

        <div className={cardCls}>
          <p className="text-sm font-bold text-slate-900">Most clicked</p>
          <p className="mb-2 text-xs text-slate-500">Shopper interest by product</p>
          {(data?.topClicked.length || 0) > 0 ? (
            <ul className="space-y-2.5">
              {(data?.topClicked || []).map((p) => {
                const max = Math.max(1, ...(data?.topClicked.map((x) => x.clicks) || [1]))
                return (
                  <li key={p.id}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold text-slate-800">{p.name}</p>
                      <span className="shrink-0 text-[11px] font-bold tabular-nums text-slate-500">{p.clicks} clicks</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.round((p.clicks / max) * 100)}%` }} />
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="py-10 text-center text-xs text-slate-400">Clicks will rank here</p>
          )}
        </div>

        <div className={cardCls}>
          <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900"><BadgeCheck className="h-4 w-4 text-emerald-500" /> Coupon leaderboard</p>
          <p className="mb-2 text-xs text-slate-500">Usage vs limits</p>
          {(data?.topCoupons.length || 0) > 0 ? (
            <ul className="space-y-2.5">
              {(data?.topCoupons || []).map((c) => (
                <li key={c.code}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-mono text-xs font-bold text-slate-800">{c.code}</p>
                    <span className="shrink-0 text-[11px] font-bold tabular-nums text-slate-500">
                      {c.uses}{c.max_uses > 0 ? `/${c.max_uses}` : ""} used
                    </span>
                  </div>
                  {c.max_uses > 0 && (
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, Math.round((c.uses / c.max_uses) * 100))}%` }} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-10 text-center text-xs text-slate-400">Create coupons in Promotions</p>
          )}
        </div>

        <div className={cardCls + " bg-gradient-to-br from-slate-900 to-slate-800 !border-slate-900 text-white"}>
          <p className="text-sm font-bold">Conversion snapshot</p>
          <p className="mb-3 text-xs text-slate-400">Clicks → paid orders</p>
          <p className="text-4xl font-extrabold tabular-nums">{t?.clickToOrder || 0}<span className="text-lg text-slate-400">%</span></p>
          <div className="mt-3 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-300"><span>Clicks</span><span className="font-bold tabular-nums">{(t?.clicks || 0).toLocaleString()}</span></div>
            <div className="flex justify-between text-slate-300"><span>Conversions tracked</span><span className="font-bold tabular-nums">{(t?.conversions || 0).toLocaleString()}</span></div>
            <div className="flex justify-between text-slate-300"><span>Paid orders</span><span className="font-bold tabular-nums">{t?.paid || 0}</span></div>
            <div className="flex justify-between text-slate-300"><span>Avg order</span><span className="font-bold tabular-nums">${t?.avgOrder || 0}</span></div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <MarketBadge tone="emerald" dot pulse>
              Store live
            </MarketBadge>
            <MarketBadge tone="sky">
              {overview?.active ?? 0} live products
            </MarketBadge>
          </div>
        </div>
      </div>
    </div>
  )
}
