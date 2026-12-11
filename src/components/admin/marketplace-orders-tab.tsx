"use client"

import { Fragment, useCallback, useEffect, useState } from "react"
import {
  PackageSearch, ReceiptText, RefreshCw, RotateCcw, Download, Search,
  ChevronDown, ChevronRight, ChevronsLeft, ChevronsRight, ChevronLeft, ChevronUp,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import {
  marketBtnDarkCls,
  marketBtnGhostCls,
  MarketBadge,
  MarketEmpty,
  MarketLoading,
  MarketNotice,
  MarketPageBar,
  type MarketTone,
} from "@/components/admin/marketplace-ui"
import { cn } from "@/lib/utils"

interface OrderItem {
  id: string
  name: string
  qty: number
  unit_usd: number
  image?: string | null
  cj_vid?: string | null
  cj_pid?: string | null
}

interface VariantOpt {
  vid: string
  label: string
  price: number | null
  image: string
  stock: number | null
}

interface Order {
  id: string
  email: string
  items: OrderItem[]
  subtotal_usd: number | null
  shipping_usd: number | null
  total_usd: number | null
  total_ngn: number | null
  paystack_reference: string | null
  paystack_status: string
  cj_order_id: string | null
  cj_order_ref: string | null
  cj_status: string | null
  fulfill_error: string | null
  status: string
  ship_name: string | null
  ship_phone: string | null
  ship_address: string | null
  ship_city: string | null
  ship_state: string | null
  ship_zip: string | null
  ship_country: string | null
  ship_method: string | null
  ship_eta: string | null
  coupon_code?: string | null
  discount_usd?: number | null
  created_at: string
}

const STATUSES = ["pending", "paid", "fulfilled", "delivered", "cancelled"]

const statusBadgeTone: Record<string, MarketTone> = {
  pending: "neutral",
  paid: "blue",
  fulfilled: "violet",
  delivered: "emerald",
  cancelled: "red",
}

/** Weekly comparison for the KPI band ("+4.7% from last week"). */
function weeklyDelta(orders: Order[], key: "count" | "revenue"): { pct: number | null; current: number; prev: number } {
  const now = Date.now()
  const week = 7 * 86400000
  const paid = orders.filter((o) => ["paid", "fulfilled", "delivered"].includes(o.status))
  const rows = key === "count" ? orders : paid
  const val = (o: Order) => (key === "count" ? 1 : Number(o.total_usd) || 0)
  const current = rows.filter((o) => now - Date.parse(o.created_at) <= week).reduce((s, o) => s + val(o), 0)
  const prev = rows
    .filter((o) => {
      const age = now - Date.parse(o.created_at)
      return age > week && age <= 2 * week
    })
    .reduce((s, o) => s + val(o), 0)
  if (prev <= 0) return { pct: current > 0 ? 100 : null, current, prev }
  return { pct: Math.round(((current - prev) / prev) * 1000) / 10, current, prev }
}

function DeltaChip({ stat }: { stat: { pct: number | null; current: number; prev: number } }) {
  if (stat.pct === null || !Number.isFinite(stat.pct)) {
    return <span className="text-[11px] font-semibold text-slate-400">no baseline yet</span>
  }
  if (stat.current === 0) return <span className="text-[11px] font-semibold text-slate-400">0 from last week</span>
  const up = stat.pct >= 0
  return (
    <span className={`inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums ${up ? "text-emerald-600" : "text-red-600"}`}>
      {up ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
      {up ? "+" : ""}
      {stat.pct.toFixed(1)}% <span className="font-semibold text-slate-400">from last week</span>
    </span>
  )
}

function kpiCard(pill: string, value: string, label: string, stat?: { pct: number | null; current: number; prev: number }, tone = "text-slate-900") {
  return (
    <div className="flex-1 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-500">{pill}</span>
        <span className="text-[11px] font-semibold text-slate-400">{label}</span>
      </div>
      <p className={`mt-2 text-2xl font-extrabold leading-none tabular-nums ${tone}`}>{value}</p>
      <div className="mt-1.5">{stat ? <DeltaChip stat={stat} /> : <span className="text-[11px] font-semibold text-slate-400">all time</span>}</div>
    </div>
  )
}

function csvCell(v: unknown): string {
  const s = String(v ?? "")
  // Formula-injection guard: neutralise =,+,-,@ leaders in exports.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return `"${safe.replace(/"/g, '""')}"`
}

export function MarketplaceOrdersTab() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState("")
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [retrying, setRetrying] = useState("")
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [cjCost, setCjCost] = useState<Record<string, { loading: boolean; product?: number; postage?: number; total?: number; track?: string | null; error?: string }>>({})
  const [varPick, setVarPick] = useState<Record<string, { open: boolean; loading: boolean; options: VariantOpt[]; picked: string; saving: boolean; error: string }>>({})
  // Table ergonomics (EvenTum style): selection + pagination.
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(25)

  const load = useCallback(async () => {
    const r = await fetch("/admin/marketplace/api?section=orders", { cache: "no-store" }).then((x) => x.json()).catch(() => null)
    if (r?.orders) setOrders(r.orders)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
    // Live: new checkouts + fulfillment changes arrive instantly.
    const supabase = createClient()
    const ch = supabase
      .channel(`admin_market_orders_${Date.now()}_${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "marketplace_orders" }, () => load())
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

  const setStatus = async (id: string, status: string) => {
    const res = await fetch("/admin/marketplace/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "order-status", id, status }),
    })
    if (res.ok) {
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)))
      setNotice(`Order marked ${status}.`)
      setTimeout(() => setNotice(""), 3000)
    }
  }

  const loadCj = async (o: Order) => {
    if (!o.cj_order_id || !o.paystack_reference) return
    setCjCost((p) => ({ ...p, [o.id]: { loading: true } }))
    try {
      const r = await fetch(
        `/api/marketplace/orders/track?reference=${encodeURIComponent(o.paystack_reference)}&email=${encodeURIComponent(o.email)}`
      ).then((x) => x.json())
      const t = r?.tracking as { productAmount?: number; postageAmount?: number; orderAmount?: number; trackNumber?: string | null } | null
      if (t && t.orderAmount != null) {
        setCjCost((p) => ({
          ...p,
          [o.id]: {
            loading: false,
            product: Number(t.productAmount) || 0,
            postage: Number(t.postageAmount) || 0,
            total: Number(t.orderAmount) || 0,
            track: t.trackNumber || null,
          },
        }))
      } else {
        setCjCost((p) => ({ ...p, [o.id]: { loading: false, error: "CJ has no bill yet - pay the CJ order in your CJ dashboard first." } }))
      }
    } catch {
      setCjCost((p) => ({ ...p, [o.id]: { loading: false, error: "Could not reach CJ right now." } }))
    }
  }

  // Admin variant picker for lines the auto-heal could not resolve
  // (genuinely ambiguous options like 18Pro vs 18Pro Max). Options load
  // lazily per line so CJ is never hammered with burst queries.
  const varKey = (orderId: string, lineId: string) => `${orderId}::${lineId}`

  const toggleVarPicker = async (orderId: string, line: OrderItem) => {
    const k = varKey(orderId, line.id)
    const cur = varPick[k]
    if (cur?.open) {
      setVarPick((p) => ({ ...p, [k]: { ...cur, open: false } }))
      return
    }
    setVarPick((p) => ({ ...p, [k]: { open: true, loading: true, options: [], picked: "", saving: false, error: "" } }))
    try {
      const d = await fetch(`/api/marketplace/variants?product_id=${encodeURIComponent(line.id)}`).then((x) => x.json())
      const opts = (Array.isArray(d?.variants) ? d.variants : []) as VariantOpt[]
      setVarPick((p) => ({
        ...p,
        [k]: { open: true, loading: false, options: opts, picked: opts.length === 1 ? opts[0].vid : "", saving: false, error: opts.length === 0 ? (d?.error ? `CJ: ${String(d.error).slice(0, 120)}` : "CJ returned no options for this product.") : "" },
      }))
    } catch {
      setVarPick((p) => ({ ...p, [k]: { open: true, loading: false, options: [], picked: "", saving: false, error: "Could not reach CJ right now - try again." } }))
    }
  }

  const saveVarPick = async (orderId: string, line: OrderItem) => {
    const k = varKey(orderId, line.id)
    const cur = varPick[k]
    if (!cur?.picked || cur.saving) return
    setVarPick((p) => ({ ...p, [k]: { ...cur, saving: true, error: "" } }))
    try {
      const r = await fetch("/admin/marketplace/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "fulfill-set-variant", id: orderId, line_id: line.id, cj_vid: cur.picked }),
      }).then((x) => x.json())
      if (r?.success) {
        setNotice(`Variant saved for "${line.name.slice(0, 40)}" - hit Retry CJ fulfillment.`)
        setTimeout(() => setNotice(""), 5000)
        load()
      } else {
        setVarPick((p) => ({ ...p, [k]: { ...cur, saving: false, error: r?.error || "Could not save." } }))
      }
    } catch {
      setVarPick((p) => ({ ...p, [k]: { ...cur, saving: false, error: "Could not save. Check your connection." } }))
    }
  }

  const retry = async (id: string) => {
    setRetrying(id)
    setNotice("")
    try {
      const r = await fetch("/admin/marketplace/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "fulfill-retry", id }),
      }).then((x) => x.json())
      if (r?.success) {
        setNotice(`Sent to CJ - fulfillment order ${r.cj_order_id}.`)
        load()
      } else {
        setNotice(r?.error || "Retry failed - see order details.")
        load()
      }
    } finally {
      setRetrying("")
      setTimeout(() => setNotice(""), 5000)
    }
  }

  const paidCount = orders.filter((o) => ["paid", "fulfilled", "delivered"].includes(o.status)).length
  const needsFulfill = orders.filter((o) => o.status === "paid" && !o.cj_order_id).length
  const collectedUsd = orders
    .filter((o) => ["paid", "fulfilled", "delivered"].includes(o.status))
    .reduce((s, o) => s + (Number(o.total_usd) || 0), 0)

  const q = query.trim().toLowerCase()
  const shown = orders.filter((o) => {
    const matchQ =
      !q ||
      (o.paystack_reference || "").toLowerCase().includes(q) ||
      o.email.toLowerCase().includes(q) ||
      (o.ship_name || "").toLowerCase().includes(q) ||
      (o.ship_city || "").toLowerCase().includes(q) ||
      (Array.isArray(o.items) ? o.items : []).some((it) => (it.name || "").toLowerCase().includes(q))
    const matchS = statusFilter === "all" || o.status === statusFilter
    return matchQ && matchS
  })

  const statusCounts: Record<string, number> = { all: orders.length }
  for (const s of STATUSES) statusCounts[s] = orders.filter((o) => o.status === s).length

  const exportCsv = (rows: Order[]) => {
    const head = ["reference", "email", "name", "city", "country", "date", "status", "subtotal_usd", "shipping_usd", "total_usd", "total_ngn", "coupon", "cj_order"]
    const body = rows.map((o) =>
      [
        o.paystack_reference || o.id,
        o.email,
        o.ship_name || "",
        o.ship_city || "",
        o.ship_country || "",
        o.created_at,
        o.status,
        o.subtotal_usd ?? "",
        o.shipping_usd ?? "",
        o.total_usd ?? "",
        o.total_ngn ?? "",
        o.coupon_code || "",
        o.cj_order_id || "",
      ]
        .map(csvCell)
        .join(",")
    )
    const blob = new Blob([[head.join(","), ...body].join("\n")], { type: "text/csv;charset=utf-8" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `techpivo-orders-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
    setNotice(`Exported ${rows.length} order${rows.length === 1 ? "" : "s"}.`)
    setTimeout(() => setNotice(""), 3000)
  }

  // Filter changes reset pagination.
  useEffect(() => {
    setPage(1)
  }, [query, statusFilter, perPage])

  const pageCount = Math.max(1, Math.ceil(shown.length / perPage))
  const safePage = Math.min(page, pageCount)
  const pageRows = shown.slice((safePage - 1) * perPage, safePage * perPage)
  const allOnPageSelected = pageRows.length > 0 && pageRows.every((o) => selected.has(o.id))

  const toggleRow = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const revDelta = weeklyDelta(orders, "revenue")
  const countDelta = weeklyDelta(orders, "count")

  if (loading) {
    return <MarketLoading label="Loading orders..." />
  }

  if (orders.length === 0) {
    return (
      <div>
        <MarketPageBar
          icon={ReceiptText}
          title="Orders"
          desc="Payments & fulfillment - every checkout lands here"
        />
        <MarketEmpty
          icon={PackageSearch}
          title="No orders yet"
          desc="Paid checkouts appear here instantly with payment + fulfillment status."
        />
      </div>
    )
  }

  return (
    <div>
      <MarketPageBar
        icon={ReceiptText}
        title="Orders"
        desc="Payments & fulfillment - new checkouts land here live"
        badge={
          needsFulfill > 0 ? (
            <MarketBadge tone="amber" dot pulse>
              {needsFulfill} need action
            </MarketBadge>
          ) : undefined
        }
        actions={
          <>
            <button
              onClick={() => exportCsv(selected.size > 0 ? orders.filter((o) => selected.has(o.id)) : shown)}
              className={marketBtnGhostCls}
              title={selected.size > 0 ? `Export ${selected.size} selected` : "Export the filtered view"}
            >
              <Download className="h-4 w-4" /> Export{selected.size > 0 ? ` (${selected.size})` : ""}
            </button>
            <button onClick={load} className={marketBtnGhostCls}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>
          </>
        }
      />

      {/* KPI band - EvenTum style: pill + big number + week-over-week */}
      <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:gap-3">
        {kpiCard("Total", `$${collectedUsd.toFixed(2)}`, "Revenue (paid)", revDelta)}
        {kpiCard("Total", String(orders.length), "Orders", countDelta)}
        {kpiCard("Action", String(needsFulfill), "Needs fulfillment", undefined, needsFulfill > 0 ? "text-amber-600" : "text-slate-900")}
        {kpiCard("Avg", `$${(paidCount ? collectedUsd / paidCount : 0).toFixed(2)}`, "Per paid order")}
      </div>

      {/* Order Summary card: toolbar + table (EvenTum) */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            <p className="text-sm font-extrabold text-slate-900">Order Summary</p>
            <p className="text-xs text-slate-500">Overview of all orders, fulfillment and revenue.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search..."
                aria-label="Search orders"
                className="w-44 rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2 text-xs focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-100 sm:w-56"
              />
            </div>
            <button
              onClick={() => exportCsv(selected.size > 0 ? orders.filter((o) => selected.has(o.id)) : shown)}
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50"
              aria-label="Export orders"
              title="Export CSV"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button onClick={load} className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50" aria-label="Refresh orders" title="Refresh">
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* status filter pills */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-4 py-2">
          {["all", ...STATUSES]
            .filter((s) => s === "all" || (statusCounts[s] || 0) > 0 || s === statusFilter)
            .map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] font-bold capitalize transition-colors",
                  statusFilter === s
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                {s} <span className="tabular-nums opacity-70">({statusCounts[s] || 0})</span>
              </button>
            ))}
          <span className="ml-auto text-[11px] font-semibold tabular-nums text-slate-400">
            {shown.length} of {orders.length} shown
            {selected.size > 0 && ` · ${selected.size} selected`}
          </span>
        </div>

        {notice && <div className="px-4 pt-3"><MarketNotice>{notice}</MarketNotice></div>}

        {shown.length === 0 ? (
          <MarketEmpty
            icon={PackageSearch}
            title="No orders match your filters"
            desc="Try a different status tab or clear the search to see every order."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="w-9 px-4 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Select all on this page"
                      checked={allOnPageSelected}
                      onChange={(e) =>
                        setSelected((s) => {
                          const n = new Set(s)
                          for (const o of pageRows) {
                            if (e.target.checked) n.add(o.id)
                            else n.delete(o.id)
                          }
                          return n
                        })
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300"
                    />
                  </th>
                  <th className="px-2 py-2.5 font-semibold">Order Id</th>
                  <th className="px-2 py-2.5 font-semibold">Items</th>
                  <th className="px-2 py-2.5 font-semibold">Buyer</th>
                  <th className="px-2 py-2.5 font-semibold">Date</th>
                  <th className="px-2 py-2.5 text-right font-semibold">Total</th>
                  <th className="px-2 py-2.5 font-semibold">Status</th>
                  <th className="w-10 px-2 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {pageRows.map((o) => {
                  const needsAction = o.status === "paid" && !o.cj_order_id
                  const items = Array.isArray(o.items) ? o.items : []
                  return (
                    <Fragment key={o.id}>
                      <tr
                        key={o.id}
                        className={cn(
                          "border-b border-slate-50 transition-colors hover:bg-slate-50/70",
                          selected.has(o.id) && "bg-amber-50/40",
                          needsAction && "bg-amber-50/50"
                        )}
                      >
                        <td className="px-4 py-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Select order ${o.paystack_reference || o.id}`}
                            checked={selected.has(o.id)}
                            onChange={() => toggleRow(o.id)}
                            className="h-3.5 w-3.5 rounded border-slate-300"
                          />
                        </td>
                        <td className="px-2 py-2.5">
                          <span className="font-mono text-xs font-bold text-slate-800">{o.paystack_reference || o.id.slice(0, 8)}</span>
                          {needsAction && (
                            <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800">ACTION</span>
                          )}
                          {o.coupon_code && (
                            <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">{o.coupon_code}</span>
                          )}
                        </td>
                        <td className="max-w-[220px] px-2 py-2.5">
                          <p className="truncate text-xs font-semibold text-slate-700">
                            {items[0]?.name || "-"}
                            {items.length > 1 && <span className="text-slate-400"> +{items.length - 1} more</span>}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {items.reduce((s, it) => s + (it.qty || 0), 0)} item(s)
                            {o.ship_method ? ` · ${o.ship_method}` : ""}
                          </p>
                        </td>
                        <td className="max-w-[180px] px-2 py-2.5">
                          <p className="truncate text-xs font-semibold text-slate-800">{o.ship_name || o.email.split("@")[0]}</p>
                          <p className="truncate text-[11px] text-slate-400">{o.email}</p>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 text-xs tabular-nums text-slate-500">
                          {new Date(o.created_at).toLocaleDateString()}{" "}
                          <span className="text-slate-300">{new Date(o.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 text-right">
                          <p className="text-xs font-extrabold tabular-nums text-slate-900">₦{Number(o.total_ngn || 0).toLocaleString()}</p>
                          <p className="text-[11px] tabular-nums text-slate-400">${Number(o.total_usd || 0).toFixed(2)}</p>
                        </td>
                        <td className="px-2 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <MarketBadge tone={statusBadgeTone[o.status] || "neutral"} dot>
                              {o.status}
                            </MarketBadge>
                            <select
                              value={o.status}
                              onChange={(e) => setStatus(o.id, e.target.value)}
                              className="cursor-pointer rounded-md border border-slate-200 bg-white px-1 py-0.5 text-[10px] font-semibold text-slate-500 focus:border-amber-500 focus:outline-none"
                              aria-label={`Order status for ${o.paystack_reference}`}
                            >
                              {STATUSES.map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="px-2 py-2.5">
                          <button
                            onClick={() => setOpen((p) => ({ ...p, [o.id]: !p[o.id] }))}
                            className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-50"
                            aria-label={open[o.id] ? "Hide order details" : "Show order details"}
                          >
                            {open[o.id] ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                          </button>
                        </td>
                      </tr>
                      {open[o.id] && (
                        <tr key={`${o.id}-detail`} className="bg-slate-50/80">
                          <td colSpan={8} className="px-4 py-3">
                            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-600 space-y-1.5">
                              <p>
                                <span className="font-bold text-slate-800">Customer:</span> {o.ship_name || "-"} · {o.email} · {o.ship_phone || "no phone"}
                              </p>
                              <p>
                                <span className="font-bold text-slate-800">Address:</span>{" "}
                                {[o.ship_address, [o.ship_city, o.ship_state, o.ship_zip].filter(Boolean).join(" "), o.ship_country].filter(Boolean).join(", ") || "-"}
                              </p>
                              <p>
                                <span className="font-bold text-slate-800">Courier:</span> {o.ship_method || "-"}
                                {o.ship_eta ? ` (${o.ship_eta})` : ""}
                              </p>
                              <p>
                                <span className="font-bold text-slate-800">Breakdown:</span> subtotal ${Number(o.subtotal_usd || 0).toFixed(2)} + shipping $
                                {Number(o.shipping_usd || 0).toFixed(2)} = ${Number(o.total_usd || 0).toFixed(2)} · charged ₦
                                {Number(o.total_ngn || 0).toLocaleString()}
                                {Number(o.discount_usd) > 0 && ` · coupon ${o.coupon_code || ""} -$${Number(o.discount_usd).toFixed(2)}`}
                              </p>
                              <p>
                                <span className="font-bold text-slate-800">Payment:</span> {o.paystack_status}
                                <span className="ml-2 font-bold text-slate-800">Fulfillment:</span>{" "}
                                {o.cj_order_id
                                  ? `CJ order ${o.cj_order_ref || o.cj_order_id}${o.cj_order_ref && o.cj_order_ref !== o.cj_order_id ? ` (id ${o.cj_order_id})` : ""} (${o.cj_status || "submitted"})`
                                  : `not sent to CJ${o.cj_status ? ` (${o.cj_status})` : ""}`}
                              </p>
                              {o.cj_order_id && (
                                <div>
                                  {!cjCost[o.id] && (
                                    <button onClick={() => loadCj(o)} className="text-xs font-semibold text-amber-700 hover:text-amber-800 underline underline-offset-2">
                                      Show what CJ charged vs what you kept
                                    </button>
                                  )}
                                  {cjCost[o.id]?.loading && <p className="text-slate-500">Asking CJ...</p>}
                                  {cjCost[o.id]?.error && <p className="text-amber-700">{cjCost[o.id]!.error}</p>}
                                  {cjCost[o.id]?.total != null && (
                                    <p>
                                      <span className="font-bold text-slate-800">CJ bill:</span> product ${cjCost[o.id]!.product!.toFixed(2)} + postage $
                                      {cjCost[o.id]!.postage!.toFixed(2)} = ${cjCost[o.id]!.total!.toFixed(2)} · you collected $
                                      {Number(o.total_usd || 0).toFixed(2)} →{" "}
                                      <span
                                        className={`font-bold ${Number(o.total_usd || 0) - cjCost[o.id]!.total! >= 0 ? "text-emerald-700" : "text-red-700"}`}
                                      >
                                        you keep ${(Number(o.total_usd || 0) - cjCost[o.id]!.total!).toFixed(2)}
                                      </span>{" "}
                                      <span className="text-slate-400">(before gateway fee)</span>
                                      {cjCost[o.id]!.track ? (
                                        <span className="block mt-0.5">
                                          Tracking: <span className="font-semibold text-slate-800">{cjCost[o.id]!.track}</span>
                                        </span>
                                      ) : (
                                        <span className="block mt-0.5 text-slate-400">No tracking yet - CJ issues it after they ship.</span>
                                      )}
                                    </p>
                                  )}
                                </div>
                              )}
                              {o.fulfill_error && (
                                <p className="text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1.5">
                                  <span className="font-bold">CJ error:</span> {o.fulfill_error}
                                </p>
                              )}
                              {needsAction && items.some((it) => !(it as OrderItem).cj_vid) && (
                                <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-2 py-2 space-y-1.5">
                                  <p className="font-bold text-amber-900">Pick the supplier option for each line below, then retry:</p>
                                  {items.map((it, i) => {
                                    const line = it as OrderItem
                                    if (line.cj_vid) return null
                                    const k = varKey(o.id, line.id)
                                    const st = varPick[k]
                                    return (
                                      <div key={`${line.id}-${i}`} className="rounded-md bg-white border border-amber-200 px-2 py-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-semibold text-slate-800 line-clamp-1">{line.name} x {line.qty}</span>
                                          <button
                                            onClick={() => toggleVarPicker(o.id, line)}
                                            className="shrink-0 text-[11px] font-bold text-amber-800 underline underline-offset-2 hover:text-amber-900"
                                          >
                                            {st?.open ? "Hide options" : "Choose option"}
                                          </button>
                                        </div>
                                        {st?.open && (
                                          <div className="mt-1.5 space-y-1.5">
                                            {st.loading && <p className="text-slate-500">Asking CJ for options...</p>}
                                            {st.error && <p className="text-amber-800">{st.error}</p>}
                                            {!st.loading && st.options.length > 0 && (
                                              <div className="flex flex-col sm:flex-row gap-1.5">
                                                <select
                                                  value={st.picked}
                                                  onChange={(e) => setVarPick((p) => ({ ...p, [k]: { ...st, picked: e.target.value } }))}
                                                  className="flex-1 text-xs border rounded-lg px-2 py-1.5 bg-white"
                                                  aria-label={`Supplier option for ${line.name}`}
                                                >
                                                  <option value="">Select the exact option...</option>
                                                  {st.options.map((v) => (
                                                    <option key={v.vid} value={v.vid}>
                                                      {v.label.slice(0, 90)}
                                                      {v.price != null ? ` - $${Number(v.price).toFixed(2)}` : ""}
                                                    </option>
                                                  ))}
                                                </select>
                                                <button
                                                  onClick={() => saveVarPick(o.id, line)}
                                                  disabled={!st.picked || st.saving}
                                                  className="text-[11px] font-bold bg-slate-900 text-white rounded-lg px-3 py-1.5 disabled:opacity-50"
                                                >
                                                  {st.saving ? "Saving..." : "Save"}
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    )
                                  })}
                                </div>
                              )}
                              {needsAction && (
                                <button onClick={() => retry(o.id)} disabled={retrying === o.id} className={marketBtnDarkCls + " text-xs px-3 py-1.5"}>
                                  <RotateCcw className={`h-3.5 w-3.5 ${retrying === o.id ? "animate-spin" : ""}`} />
                                  {retrying === o.id ? "Sending to CJ..." : "Retry CJ fulfillment"}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* table footer - items per page + pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold">Items per page</span>
            <select
              value={perPage}
              onChange={(e) => setPerPage(Number(e.target.value))}
              className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold focus:border-amber-500 focus:outline-none"
              aria-label="Items per page"
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <span className="tabular-nums">
              {shown.length === 0 ? 0 : (safePage - 1) * perPage + 1}–{Math.min(safePage * perPage, shown.length)} of {shown.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage(1)}
              disabled={safePage <= 1}
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
              aria-label="First page"
            >
              <ChevronsLeft className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
              aria-label="Previous page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-2 text-xs font-bold tabular-nums text-slate-600">
              {safePage} / {pageCount}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              disabled={safePage >= pageCount}
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
              aria-label="Next page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setPage(pageCount)}
              disabled={safePage >= pageCount}
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
              aria-label="Last page"
            >
              <ChevronsRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className={cn("mt-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]")}>
        <p className="mb-1 text-sm font-extrabold text-slate-900">How you make money on every order</p>
        <p className="text-xs leading-relaxed text-slate-600">
          Customer pays <strong>(your price + shipping)</strong> → you pay CJ <strong>(their cost + their postage)</strong> + a small gateway fee →{" "}
          <strong>you keep the difference</strong>. Three guardrails protect you: shipping is charged at live CJ rates <strong>+35%</strong>; every product
          carries a real margin floor (see Pricing &amp; Profit); fallback shipping is <strong>$9</strong>. Free shipping over $35 means you absorb postage on
          big baskets - deliberate, the basket covers it.
        </p>
      </div>
    </div>
  )
}
