import "server-only"
import { FX_FALLBACK_USD_BASE } from "@/lib/fx-shared"

const FX_API = "https://open.er-api.com/v6/latest/USD"
const FX_FALLBACK_API = "https://api.frankfurter.app/latest?from=USD"

let liveCache: { t: number; perNgn: Record<string, number> } | null = null

async function fetchExternal(url: string, timeoutMs = 8000): Promise<any> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: ctrl.signal, next: { revalidate: 3600 } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

function toPerNgn(usdRates: Record<string, number>): Record<string, number> {
  const ngnUsd = Number(usdRates["NGN"]) || 0
  if (!ngnUsd) throw new Error("NGN rate missing")
  const out: Record<string, number> = { NGN: 1, USD: ngnUsd }
  // Some providers omit the base currency (USD) from `rates`; without an
  // explicit USD entry every USD→X rate collapses to 1 (see `getFxRate`).
  for (const [code, rate] of Object.entries(usdRates)) {
    const r = Number(rate)
    if (code === "NGN" || code === "USD" || !r || r <= 0) continue
    out[code] = ngnUsd / r
  }
  return out
}

// Live USD-based rates from open.er-api.com, frankfurter fallback, static fallback last.
// Cached in-memory for 6h to stay well within free-tier limits.
export async function getFxRatesPerNgn(): Promise<{ rates: Record<string, number>; updatedAt: string; source: "live" | "fallback" }> {
  if (liveCache && Date.now() - liveCache.t < 6 * 60 * 60 * 1000) {
    return { rates: liveCache.perNgn, updatedAt: new Date(liveCache.t).toISOString(), source: "live" }
  }
  try {
    const data = await fetchExternal(FX_API)
    if (data?.result === "success" && data.rates) {
      const perNgn = toPerNgn(data.rates)
      liveCache = { t: Date.now(), perNgn }
      return { rates: perNgn, updatedAt: new Date(data.time_last_update_unix * 1000 || Date.now()).toISOString(), source: "live" }
    }
    throw new Error("bad payload")
  } catch {
    try {
      const data = await fetchExternal(FX_FALLBACK_API)
      if (data?.rates) {
        const perNgn = toPerNgn(data.rates)
        liveCache = { t: Date.now(), perNgn }
        return { rates: perNgn, updatedAt: new Date(data.date || Date.now()).toISOString(), source: "live" }
      }
    } catch {
      /* both providers down — static fallback */
    }
    // Static per-NGN fallback derived from the USD-base fallback rates
    // (rate[code] = NGN per 1 USD ÷ NGN per 1 code), so NGN=1 and USD=1600.
    const ngnPerUsd = Number(FX_FALLBACK_USD_BASE.NGN) || 1600
    const fallbackPerNgn: Record<string, number> = { NGN: 1, USD: ngnPerUsd }
    for (const [code, usdPerCode] of Object.entries(FX_FALLBACK_USD_BASE)) {
      const r = Number(usdPerCode)
      if (code === "NGN" || code === "USD" || !r || r <= 0) continue
      fallbackPerNgn[code] = Math.round((ngnPerUsd / r) * 100000) / 100000
    }
    return { rates: fallbackPerNgn, updatedAt: "", source: "fallback" }
  }
}

export async function getFxRate(from: string, to: string): Promise<{ rate: number; updatedAt: string; source: "live" | "fallback" }> {
  const { rates, updatedAt, source } = await getFxRatesPerNgn()
  const a = Number(rates[from]) || 1
  const b = Number(rates[to]) || Number(rates[from]) || 1
  return { rate: a / b, updatedAt, source }
}

// ---- Admin manual overrides (USD base) -------------------------------------
// The storefront prices with fetchManualRates() (fx-shared): manual rows in
// `marketplace_exchange_rates` ALWAYS beat the automatic feed. The checkout
// charge must use the SAME numbers, or the shopper sees one total and the
// gateway charges another (the "checkout price != payment portal price" bug).
let manualCache: { t: number; rates: Record<string, number> } | null = null
const MANUAL_CACHE_MS = 60 * 1000

async function getManualUsdRates(): Promise<Record<string, number>> {
  const now = Date.now()
  if (manualCache && now - manualCache.t < MANUAL_CACHE_MS) return manualCache.rates
  const out: Record<string, number> = {}
  try {
    const { createClient } = await import("@/lib/supabase/admin")
    const supabase = createClient()
    const { data } = await supabase
      .from("marketplace_exchange_rates")
      .select("quote_currency,rate")
      .eq("base_currency", "USD")
      .limit(60)
    for (const row of (data || []) as Array<{ quote_currency?: string; rate?: number | string }>) {
      const code = String(row.quote_currency || "").toUpperCase()
      const r = Number(row.rate)
      if (!code || code === "USD" || !Number.isFinite(r) || r <= 0) continue
      out[code] = r
    }
  } catch {
    // no manual rows - pure live rates
  }
  manualCache = { t: now, rates: out }
  return out
}

/** USD -> `to` rate AS THE STOREFRONT SHOWS IT: admin manual override wins,
 *  otherwise the live feed. This is what the gateway must be charged with so
 *  the payable total is exactly the total the shopper was shown. */
export async function getMarketRate(to: string): Promise<{ rate: number; source: "manual" | "live" | "fallback" }> {
  const code = (to || "USD").toUpperCase()
  if (code === "USD") return { rate: 1, source: "manual" }
  const manual = await getManualUsdRates()
  if (Number.isFinite(manual[code]) && manual[code] > 0) {
    return { rate: manual[code], source: "manual" }
  }
  const live = await getFxRate("USD", code).catch(() => null)
  return { rate: live?.rate || (code === "NGN" ? 1600 : 1), source: live ? "live" : "fallback" }
}