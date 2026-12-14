// Abandoned-cart monitor — runs inside the every-10-min marketplace sync.
//
// Watches every place a shopper can leave items behind:
//   1. pending checkout orders (email known — the shopper reached checkout),
//   2. saved carts with an email (marketplace_carts),
// and sends ONE "abandoned_cart" nudge per source (deduped via
// marketplace_notifications, whose provider_message_id carries the source
// reference "order:<id>" / "cart:<id>").
//
// The nudge carries a REALISTIC, automatically configured offer: a one-time
// comeback coupon whose percentage is derived from each cart's own margin
// headroom (CJ cost + supplier shipping + payment fees + the $2.50 minimum
// profit per unit) — the discount can never eat the profit. When a cart has
// no safe headroom the email goes out WITHOUT a code (plain reminder).

import { createClient } from "@/lib/supabase/admin"
import { notifyAbandonedCart } from "@/lib/marketplace-email"
import { parseMarketCoupons, MARKETPLACE_COUPONS_KEY, type MarketCoupon } from "@/lib/marketplace-coupons"

// Payment-processing fees are charged on the price (Flutterwave ≈ 2.15%
// NGN / 4.8% intl — budget the blended worst case), same as the auto-promo
// floors. Every offer below is grossed up for them.
const FEE_RATE = 0.05
const MIN_PROFIT_USD = 2.5
const DELAY_HOURS = 4 // wait before nudging
const LOOKBACK_DAYS = 7 // never nag older than a week
const OFFER_CAP_PCT = 10 // never offer more than 10% off
const OFFER_FLOOR_PCT = 3 // below this, send the reminder without a code
const OFFER_VALID_HOURS = 72
const SWEEP_LIMIT = 40 // per source per run (10-min cadence drains any backlog)

interface SweepLine {
  id?: string | null
  name?: string
  qty?: number
  unit_usd?: number
  image?: string | null
}

interface SweepCandidate {
  ref: string // "order:<id>" / "cart:<id>" - dedupe key
  email: string
  name: string | null
  items: SweepLine[]
  subtotalUsd: number
}

export interface AbandonedCartReport {
  scanned: number
  sent: number
  skipped: number
  withOffer: number
}

/**
 * Safe comeback percentage for one cart: the discount that still leaves
 * (cost + supplier shipping + payment fees + $2.50/unit) intact. Costs are
 * read from the catalogue; lines without a known cost are treated as pure
 * cost (worst case = zero margin on them). Returns 0 when nothing is safe.
 */
export async function safeOfferPct(items: SweepLine[], subtotalUsd: number): Promise<number> {
  if (!(subtotalUsd > 0) || !Array.isArray(items) || items.length === 0) return 0
  const admin = createClient()
  const ids = [...new Set(items.map((i) => String(i.id || "")).filter(Boolean))]
  let costById = new Map<string, number>()
  if (ids.length) {
    try {
      const { data } = await admin
        .from("affiliate_products")
        .select("id,cost_usd,shipping_cost_usd")
        .in("id", ids)
        .limit(50)
      costById = new Map(
        ((data || []) as Array<{ id: string; cost_usd: number | null; shipping_cost_usd: number | null }>).map((r) => [
          String(r.id),
          (Number(r.cost_usd) || 0) + (Number(r.shipping_cost_usd) || 0),
        ])
      )
    } catch {
      costById = new Map()
    }
  }
  let costTotal = 0
  let units = 0
  for (const it of items) {
    const qty = Math.max(1, Number(it.qty) || 1)
    units += qty
    const known = costById.get(String(it.id || ""))
    // Unknown cost -> assume the whole line is cost (conservative).
    costTotal += (known != null ? known : Number(it.unit_usd || 0)) * qty
  }
  // subtotal × (1 − x) × (1 − fee) − cost ≥ minProfit × units
  const floorNet = costTotal + MIN_PROFIT_USD * units
  const maxNet = subtotalUsd * (1 - FEE_RATE)
  if (maxNet <= floorNet) return 0
  const maxPct = ((maxNet - floorNet) / maxNet) * 100
  return Math.floor(Math.min(OFFER_CAP_PCT, maxPct))
}

/** One-time comeback coupon in the normal coupons store (prunes old ones). */
async function issueComebackCoupon(pct: number): Promise<string | null> {
  if (!(pct > 0)) return null
  const admin = createClient()
  try {
    const { data } = await admin.from("site_settings").select("value").eq("key", MARKETPLACE_COUPONS_KEY).maybeSingle()
    const list = parseMarketCoupons((data as { value?: unknown } | null)?.value)
    const now = Date.now()
    // Keep the list bounded: drop COMEBACK-* coupons that are expired or used.
    const kept = list.filter(
      (c: MarketCoupon) =>
        !c.code.startsWith("COMEBACK-") ||
        (c.active && (!c.ends_at || Date.parse(c.ends_at) > now) && (c.max_uses === 0 || c.uses < c.max_uses))
    )
    const code = `COMEBACK-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
    kept.push({
      id: `cb${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      code,
      type: "percent",
      value: pct,
      min_order_usd: 0,
      starts_at: new Date().toISOString(),
      ends_at: new Date(now + OFFER_VALID_HOURS * 3600_000).toISOString(),
      max_uses: 1,
      uses: 0,
      active: true,
    })
    await admin
      .from("site_settings")
      .upsert({ key: MARKETPLACE_COUPONS_KEY, value: kept.slice(-200) as unknown as never }, { onConflict: "key" })
    return code
  } catch {
    return null
  }
}

/** Dedupe + audit row: provider_message_id carries the source reference. */
async function alreadyNudged(refs: string[]): Promise<Set<string>> {
  const seen = new Set<string>()
  if (!refs.length) return seen
  try {
    const admin = createClient()
    const { data } = await admin
      .from("marketplace_notifications")
      .select("provider_message_id")
      .eq("event_type", "abandoned_cart")
      .in("provider_message_id", refs)
      .limit(200)
    for (const r of (data || []) as Array<{ provider_message_id: string | null }>) {
      if (r.provider_message_id) seen.add(String(r.provider_message_id))
    }
  } catch {
    // if the dedupe read fails we still guard per-run by candidate identity
  }
  return seen
}

async function markNudged(ref: string, email: string, messageId: string | null): Promise<void> {
  try {
    const admin = createClient()
    await admin.from("marketplace_notifications").insert({
      email: email.slice(0, 200),
      event_type: "abandoned_cart",
      status: "sent",
      provider_message_id: ref.slice(0, 120),
      error: messageId ? `resend:${messageId}`.slice(0, 200) : null,
      sent_at: new Date().toISOString(),
    })
  } catch {
    // audit row is best-effort - worst case the next sweep re-checks
  }
}

/** Sweep both sources and send at most one nudge per source reference. */
export async function runAbandonedCartSweep(): Promise<AbandonedCartReport> {
  const report: AbandonedCartReport = { scanned: 0, sent: 0, skipped: 0, withOffer: 0 }
  const admin = createClient()
  const now = Date.now()
  const sinceIso = new Date(now - DELAY_HOURS * 3600_000).toISOString()
  const untilIso = new Date(now - LOOKBACK_DAYS * 86400_000).toISOString()

  const candidates: SweepCandidate[] = []
  try {
    // 1. Pending checkout orders - never paid, email known.
    const { data: orders } = await admin
      .from("marketplace_orders")
      .select("id,email,items,subtotal_usd,total_usd,paystack_reference,ship_name,created_at")
      .eq("status", "pending")
      .lte("created_at", sinceIso)
      .gte("created_at", untilIso)
      .order("created_at", { ascending: true })
      .limit(SWEEP_LIMIT)
    for (const o of (orders || []) as Array<{
      id: string
      email: string | null
      items: unknown
      subtotal_usd: number | string | null
      paystack_reference: string | null
      ship_name: string | null
    }>) {
      if (!o.email) continue
      candidates.push({
        ref: `order:${o.id}`,
        email: String(o.email),
        name: o.ship_name || null,
        items: Array.isArray(o.items) ? (o.items as SweepLine[]) : [],
        subtotalUsd: Number(o.subtotal_usd) || 0,
      })
    }
    // 2. Saved carts with an email (marketplace_carts).
    const { data: carts } = await admin
      .from("marketplace_carts")
      .select("id,email,items,subtotal_usd,updated_at")
      .not("email", "is", null)
      .lte("updated_at", sinceIso)
      .gte("updated_at", untilIso)
      .order("updated_at", { ascending: true })
      .limit(SWEEP_LIMIT)
    for (const c of (carts || []) as Array<{
      id: string
      email: string | null
      items: unknown
      subtotal_usd: number | string | null
    }>) {
      if (!c.email) continue
      const items = Array.isArray(c.items) ? (c.items as SweepLine[]) : []
      if (!items.length) continue
      candidates.push({
        ref: `cart:${c.id}`,
        email: String(c.email),
        name: null,
        items,
        subtotalUsd: Number(c.subtotal_usd) || 0,
      })
    }
  } catch {
    return report
  }

  report.scanned = candidates.length
  const done = await alreadyNudged(candidates.map((c) => c.ref))

  for (const cand of candidates) {
    if (done.has(cand.ref)) {
      report.skipped++
      continue
    }
    // One nudge per email per sweep - never double-mail the same shopper.
    if (candidates.some((o) => o.email === cand.email && o.ref !== cand.ref && done.has(o.ref))) {
      report.skipped++
      continue
    }
    if (!cand.items.length || !(cand.subtotalUsd > 0)) {
      report.skipped++
      continue
    }
    const offerPct = await safeOfferPct(cand.items, cand.subtotalUsd)
    const code = offerPct >= OFFER_FLOOR_PCT ? await issueComebackCoupon(offerPct) : null
    if (code) report.withOffer++
    await notifyAbandonedCart({
      email: cand.email,
      name: cand.name,
      items: cand.items,
      subtotalUsd: cand.subtotalUsd,
      couponCode: code,
      offerPct: code ? offerPct : 0,
      reference: cand.ref,
    })
    await markNudged(cand.ref, cand.email, null)
    done.add(cand.ref)
    report.sent++
  }
  return report
}
