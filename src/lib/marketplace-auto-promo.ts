// Auto-promo rotation: margin-safe REAL price cuts on a rotating subset of the
// catalogue. Never a uniform discount: each product gets its own percentage
// from its own margin headroom (plus the admin's Pricing & Profit floors).
// Every applied promo is recorded in `marketplace_product_promos` so the
// pre-promo price is restored when the window ends. SERVER-ONLY.

import { createClient as createAdmin } from "@/lib/supabase/admin"

export const AUTO_PROMO_SETTINGS_KEY = "marketplace_auto_promo"

export interface AutoPromoSettings {
  enabled: boolean
  /** Share of the eligible catalogue to keep on promo (percent). */
  sharePct: number
  minPct: number
  maxPct: number
  /** Promo window length in days (restores afterwards). */
  days: number
  /** Category slugs excluded from automatic promos. */
  excludeCategories: string[]
  /** Last rotation date (UTC day) - one rotation per day. */
  lastRotation?: string
}

export const DEFAULT_AUTO_PROMO: AutoPromoSettings = {
  enabled: true,
  // Festive season (Nov-Jan): a bigger share of the catalogue carries a
  // real price cut at once, deeper ceiling - the per-product margin floors
  // still guarantee every cut is profitable. Windows stay short so the
  // selection keeps rotating.
  sharePct: 15,
  minPct: 5,
  maxPct: 50,
  days: 3,
  excludeCategories: [],
}

export function parseAutoPromo(raw: unknown): AutoPromoSettings {
  const v = (raw ?? {}) as Record<string, unknown>
  const num = (x: unknown, d: number, lo: number, hi: number) => {
    const n = Number(x)
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d
  }
  return {
    enabled: v.enabled !== false,
    sharePct: num(v.sharePct, DEFAULT_AUTO_PROMO.sharePct, 1, 60),
    minPct: num(v.minPct, DEFAULT_AUTO_PROMO.minPct, 1, 60),
    maxPct: num(v.maxPct, DEFAULT_AUTO_PROMO.maxPct, 2, 75),
    days: num(v.days, DEFAULT_AUTO_PROMO.days, 1, 14),
    excludeCategories: Array.isArray(v.excludeCategories)
      ? v.excludeCategories.filter((x): x is string => typeof x === "string").slice(0, 50)
      : [],
    lastRotation: typeof v.lastRotation === "string" ? v.lastRotation : undefined,
  }
}

/** Deterministic 0..1 from a string - stable picks, no RNG at render. */
function hashUnit(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967295
}

// ---- Profit-safe discount floors ------------------------------------------
// Every promo price must still clear, on the CHARGED price:
//   * CJ product cost + supplier shipping (free-shipping orders absorb it),
//   * payment-processing fees (Flutterwave: NGN 2% + 7.5% VAT ≈ 2.15%
//     effective, international cards 4.8% — budget the blended worst case),
//   * the category gross-margin rule (profit_margin_percent),
//   * the store-wide minimum profit per unit (MARKET_MIN_MARGIN_USD = $2.50
//     parity with the base pricing rule in cj.ts).
// Fees are charged on the SALE price, so every floor is grossed up by
// 1 / (1 - fee): a discount can never eat the margin.
const PROMO_FEE_RATE = 0.05
const PROMO_MIN_PROFIT_USD = 2.5

/** Floor price that keeps the category margin % AFTER payment fees. */
function promoMarginFloor(cost: number, ship: number, marginPct: number): number {
  const m = Math.min(0.9, Math.max(0, marginPct) / 100)
  return (cost + ship) / ((1 - PROMO_FEE_RATE) * (1 - m))
}

/** Floor price that keeps at least `minProfitUsd` net profit AFTER fees. */
function promoProfitFloor(cost: number, ship: number, minProfitUsd: number): number {
  return (cost + ship + Math.max(PROMO_MIN_PROFIT_USD, minProfitUsd)) / (1 - PROMO_FEE_RATE)
}

/** The real floor: whichever rule bites first, rounded up to the cent. */
function promoFloorPrice(cost: number, ship: number, marginPct: number, minProfitUsd: number): number {
  return Math.round(Math.max(promoMarginFloor(cost, ship, marginPct), promoProfitFloor(cost, ship, minProfitUsd)) * 100) / 100
}

interface Candidate {
  id: string
  sale_price: number | null
  original_price: number | null
  cost_usd: number | null
  shipping_cost_usd: number | null
  category_slug: string | null
  stock: number | null
  clicks: number | null
}

interface CatProfit {
  profit_margin_percent: number | null
  min_profit_usd: number
}

export interface AutoPromoReport {
  restored: number
  applied: number
  skipped: number
  target: number
}

async function loadSettings(): Promise<AutoPromoSettings> {
  const admin = createAdmin()
  const { data } = await admin.from("site_settings").select("value").eq("key", AUTO_PROMO_SETTINGS_KEY).maybeSingle()
  return parseAutoPromo((data as { value?: unknown } | null)?.value)
}

async function saveSettings(s: AutoPromoSettings): Promise<void> {
  const admin = createAdmin()
  await admin.from("site_settings").upsert({ key: AUTO_PROMO_SETTINGS_KEY, value: s as unknown as never }, { onConflict: "key" })
}

/**
 * Collect EVERY ended promo (drains fully - PostgREST answers 1,000 rows per
 * request, so the old 3-page cap left expired promos live once the backlog
 * passed 3,000 rows). Ordered by ends_at so offset paging is deterministic.
 */
async function collectEndedPromos(admin: AdminLike, nowIso: string, all = false): Promise<AutoPromoRow[]> {
  const out: AutoPromoRow[] = []
  for (let page = 0; page < 50; page++) {
    let q = admin
      .from("marketplace_product_promos")
      .select("id,product_id,base_price,base_original_price")
      .order("ends_at", { ascending: true })
      .range(page * 1000, page * 1000 + 999)
    if (!all) q = q.lt("ends_at", nowIso)
    const { data: ended } = await q
    for (const row of (ended || []) as AutoPromoRow[]) out.push(row)
    if (!ended || ended.length < 1000) break
  }
  return out
}

/**
 * Restore ended promos NOW: prices snap back the moment the promo window
 * elapses (called from the 10-min sync, admin save, and Run now). Safe to
 * call when nothing is expired - it is a no-op then. Pass `{ all: true }`
 * to stop EVERY live promo (used when the engine is switched off).
 */
export async function restoreEndedPromos(opts?: { all?: boolean }): Promise<AutoPromoReport> {
  const admin = createAdmin()
  const report: AutoPromoReport = { restored: 0, applied: 0, skipped: 0, target: 0 }
  const restoreList = await collectEndedPromos(admin, new Date().toISOString(), opts?.all === true)
  report.restored = restoreList.length
  if (restoreList.length) await applyPromos(admin, restoreList, [], report)
  return report
}

/** Restore ended promos first, then rotate fresh ones onto the catalogue. */
export async function runAutoPromoRotation(opts?: { force?: boolean }): Promise<AutoPromoReport> {
  const admin = createAdmin()
  const s = await loadSettings()
  const report: AutoPromoReport = { restored: 0, applied: 0, skipped: 0, target: 0 }
  // Everything is computed in memory, then applied in ONE set-based RPC call
  // (per-row round-trips took minutes on the 32k catalogue).
  const applyList: Array<{ product_id: string; base_price: number; base_original_price: number | null; promo_price: number; pct: number }> = []

  // ---- 1. collect every ended promo for restore ----
  const nowIso = new Date().toISOString()
  const restoreList = await collectEndedPromos(admin, nowIso)
  report.restored = restoreList.length

  if (!s.enabled && !opts?.force) {
    if (restoreList.length) await applyPromos(admin, restoreList, [], report)
    return report
  }

  // ---- 2. at most one automatic rotation per UTC day ----
  const today = nowIso.slice(0, 10)
  if (!opts?.force && s.lastRotation === today) {
    if (restoreList.length) await applyPromos(admin, restoreList, [], report)
    return report
  }
  s.lastRotation = today

  // ---- 3. target size = share of the eligible catalogue ----
  const { count: eligibleCount } = await admin
    .from("affiliate_products")
    .select("id", { count: "exact", head: true })
    .eq("is_active", true)
    .not("cost_usd", "is", null)
    .gt("cost_usd", 0)
  const activePromos = await admin
    .from("marketplace_product_promos")
    .select("id", { count: "exact", head: true })
    .gt("ends_at", nowIso)
  const onPromo = activePromos.count ?? 0
  report.target = Math.round(((eligibleCount || 0) * s.sharePct) / 100)
  const want = Math.max(0, report.target - onPromo)
  if (want === 0) {
    if (restoreList.length) await applyPromos(admin, restoreList, [], report)
    await saveSettings(s)
    return report
  }

  // ---- 4. candidates: costed, sellable, not already on promo ----
  // PostgREST answers at most 1,000 rows per request (db-max-rows) - page
  // through the catalogue or the engine only ever sees the top-clicked
  // window and "skips" the other 31k products forever.
  const already = new Set<string>()
  for (let page = 0; page < 6; page++) {
    const { data: promoRows } = await admin
      .from("marketplace_product_promos")
      .select("product_id")
      .gt("ends_at", nowIso)
      .range(page * 1000, page * 1000 + 999)
    for (const r of (promoRows || []) as Array<{ product_id: string }>) already.add(String(r.product_id))
    if (!promoRows || promoRows.length < 1000) break
  }
  const rows: Candidate[] = []
  for (let page = 0; page < 8 && rows.length < 8000; page++) {
    const { data: batch } = await admin
      .from("affiliate_products")
      .select("id,sale_price,original_price,cost_usd,shipping_cost_usd,category_slug,stock,clicks")
      .eq("is_active", true)
      .not("cost_usd", "is", null)
      .gt("cost_usd", 0)
      .order("clicks", { ascending: false, nullsFirst: false })
      .range(page * 1000, page * 1000 + 999)
    if (!batch || batch.length === 0) break
    rows.push(...(batch as Candidate[]))
    if (batch.length < 1000) break
  }

  // Category profit floors.
  const { data: catRows } = await admin.from("marketplace_categories").select("slug,profit_margin_percent,min_profit_usd")
  const catBySlug = new Map<string, CatProfit>()
  for (const c of (catRows || []) as Array<{ slug: string } & CatProfit>) {
    catBySlug.set(c.slug, { profit_margin_percent: c.profit_margin_percent, min_profit_usd: Number(c.min_profit_usd) || 0 })
  }

  const exclude = new Set(s.excludeCategories)
  const endsAt = new Date(Date.now() + s.days * 86400000).toISOString()
  const dayBucket = today

  for (const p of (rows || []) as Candidate[]) {
    if (applyList.length >= want) break
    if (already.has(String(p.id))) continue
    const sale = Number(p.sale_price ?? p.original_price ?? 0)
    const cost = Number(p.cost_usd ?? 0)
    const ship = Number(p.shipping_cost_usd ?? 0)
    if (!(sale > 0) || !(cost > 0)) {
      report.skipped++
      continue
    }
    if (p.stock != null && Number(p.stock) <= 0) continue
    if (p.category_slug && exclude.has(p.category_slug)) continue

    const cat = catBySlug.get(p.category_slug || "")
    const minMarginPct = cat?.profit_margin_percent != null ? Number(cat.profit_margin_percent) : 10
    const minProfitUsd = cat?.min_profit_usd != null ? Number(cat.min_profit_usd) : 0

    // PROFIT-SAFE FLOOR: the promo price must still clear CJ cost + supplier
    // shipping + payment fees + the category margin rule + the store-wide
    // minimum profit per unit. Grossed up for fees so a discount can never
    // eat the margin (see promoFloorPrice).
    const minPrice = promoFloorPrice(cost, ship, minMarginPct, minProfitUsd)
    // Max discount that never dips under the floor.
    const maxPct = sale > minPrice ? (1 - minPrice / sale) * 100 : 0
    if (maxPct < s.minPct) {
      report.skipped++
      continue
    }

    // VARIED per product: deterministic spread between minPct and the safe cap.
    const cap = Math.min(maxPct, s.maxPct)
    const span = Math.max(0, cap - s.minPct)
    const pct = Math.round(s.minPct + span * hashUnit(`${p.id}:${dayBucket}`))
    if (pct < s.minPct) continue
    // Never sell below the floor - and report the REAL cut so the badge %
    // always matches the actual price drop.
    const promoPrice = Math.max(minPrice, Math.round(sale * (1 - pct / 100) * 100) / 100)
    const actualPct = Math.round((1 - promoPrice / sale) * 100)
    if (!(promoPrice > 0) || actualPct <= 0) continue

    applyList.push({ product_id: p.id, base_price: sale, base_original_price: p.original_price ?? null, promo_price: promoPrice, pct: actualPct })
    already.add(String(p.id))
  }

  await applyPromos(admin, restoreList, applyList, report, endsAt)
  await saveSettings(s)
  return report
}

interface AutoPromoRow {
  id: string
  product_id: string
  base_price: number
  base_original_price: number | null
}

interface ApplyRow {
  product_id: string
  base_price: number
  base_original_price: number | null
  promo_price: number
  pct: number
}

type AdminLike = ReturnType<typeof createAdmin>

/** Apply restore + fresh promos in ONE set-based RPC (seconds, not minutes). */
async function applyPromos(
  admin: AdminLike,
  restore: AutoPromoRow[],
  apply: ApplyRow[],
  report: AutoPromoReport,
  endsAt = new Date().toISOString()
): Promise<void> {
  if (!restore.length && !apply.length) return
  const { error } = await admin.rpc("marketplace_apply_product_promos", {
    p_payload: { restore, apply, ends_at: endsAt },
  })
  if (error) {
    // Nothing applied atomically - report honestly, never half-write.
    report.skipped += apply.length
    report.restored = restore.length ? 0 : report.restored
    return
  }
  report.applied += apply.length
}
