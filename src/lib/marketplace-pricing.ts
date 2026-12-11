"use client"

// TechPivo Market — multi-currency pricing.
//
// Currency architecture (USD is the GLOBAL BASE currency):
//
//   1. Base currency   = USD.  Product prices are stored and maintained in USD.
//   2. Display currency= what the shopper browses in (USD, NGN, GBP, EUR, …).
//      Prices are converted USD → display currency purely for DISPLAY.
//      The original USD price is never overwritten.
//   3. Checkout currency = USD.  The cart/checkout total is always USD.
//   4. Payment transaction currency = USD (Flutterwave charges USD).
//   5. Settlement currency = whatever the merchant's Flutterwave account settles in.
//
// Display currency selection never changes the underlying cart/order amount
// and never triggers a double conversion. Rates are fetched once (USD base)
// and shared across every display surface via the shared FX store.

import { useEffect, useState } from "react"
import { fxFormat, getLiveRate, getLiveNgnRate, subscribeToFxRate, usdToNgn } from "@/lib/fx-shared"

const MARKET_CURRENCY_KEY = "tp_market_currency_v1"
export type MarketCurrency = "USD" | "NGN" | "EUR" | "GBP" | "GHS" | "KES" | "ZAR" | "CAD" | "AUD" | "INR" | "JPY" | "AED"

export const MARKET_CURRENCIES: MarketCurrency[] = [
  "USD", "NGN", "EUR", "GBP", "GHS", "KES", "ZAR", "CAD", "AUD", "INR", "JPY", "AED",
]

/** Map ISO country code → default display currency for geo-location. */
export const COUNTRY_TO_CURRENCY: Record<string, MarketCurrency> = {
  NG: "NGN", US: "USD", GB: "GBP", EUR: "EUR", DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR",
  GH: "GHS", KE: "KES", ZA: "ZAR", CA: "CAD", AU: "AUD", IN: "INR", JP: "JPY", AE: "AED", SA: "AED",
}

/** Resolve the best default currency from a detected country code. */
export function currencyForCountry(countryCode: string | null | undefined): MarketCurrency {
  if (!countryCode) return "USD"
  const mapped = COUNTRY_TO_CURRENCY[countryCode.toUpperCase()]
  return mapped ?? "USD"
}

export function readMarketCurrency(): MarketCurrency {
  if (typeof window === "undefined") return "USD"
  try {
    const v = window.localStorage.getItem(MARKET_CURRENCY_KEY)
    if (v && MARKET_CURRENCIES.includes(v as MarketCurrency)) return v as MarketCurrency
  } catch {
    // ignore
  }
  return "USD"
}

export function setMarketCurrency(code: MarketCurrency): void {
  try {
    window.localStorage.setItem(MARKET_CURRENCY_KEY, code)
  } catch {
    // storage blocked
  }
  window.dispatchEvent(new Event("tp-market-currency"))
}

export function useMarketCurrency(): MarketCurrency {
  const [cur, setCur] = useState<MarketCurrency>("USD")
  useEffect(() => {
    setCur(readMarketCurrency())
    const sync = () => setCur(readMarketCurrency())
    window.addEventListener("tp-market-currency", sync)
    window.addEventListener("storage", sync)
    window.addEventListener("focus", sync)
    return () => {
      window.removeEventListener("tp-market-currency", sync)
      window.removeEventListener("storage", sync)
      window.removeEventListener("focus", sync)
    }
  }, [])
  return cur
}

/** Live conversion rate USD → `to` (USD base). Shared across the whole app
 *  so every surface shows identical converted prices — no double conversion. */
export function useFxRate(to: MarketCurrency): number {
  const [rate, setRate] = useState<number>(() => getLiveRate(to))
  useEffect(() => {
    setRate(getLiveRate(to))
    const unsub = (() => {
      let called = false
      return () => {
        if (called) return
        called = true
      }
    })()
    // The shared store refreshes all rates on mount/focus; subscribe keeps
    // this component in sync without issuing its own per-currency fetch.
    const unsubSub = subscribeToFxRate(() => setRate(getLiveRate(to)))
    const onFocus = () => setRate(getLiveRate(to))
    window.addEventListener("focus", onFocus)
    return () => {
      unsubSub()
      window.removeEventListener("focus", onFocus)
    }
  }, [to])
  return rate
}

/** Back-compat: live NGN-per-USD rate (USD base). */
export function useLiveNgnRate(): number {
  return useFxRate("NGN")
}

/** Single-currency display honoring the header switch: "$4.92" / "₦7,872" / "€4.50" … */
export function formatMarketPrice(usd: number | null | undefined, rate: number, currency: MarketCurrency): string {
  const u = Number(usd ?? 0)
  if (!Number.isFinite(u) || u <= 0) return "—"
  if (currency === "USD") return fxFormat(u, "USD")
  const converted = Math.round(u * rate * 100) / 100
  // NGN charges are whole naira at the gateway - the figure here must be
  // the identical integer the payment page shows (no kobo drift).
  return fxFormat(converted, currency, { maxFrac: currency === "JPY" || currency === "NGN" ? 0 : 2 })
}

/** Dual display: "$4.92 · ₦7,872". NGN has no kobo. */
export function dualPrice(usd: number | null | undefined, rate: number): string {
  const u = Number(usd ?? 0)
  if (!Number.isFinite(u) || u <= 0) return "—"
  return `${fxFormat(u, "USD")} · ${fxFormat(Math.round(u * rate * 100) / 100, "NGN", { maxFrac: 0 })}`
}

/** Whole-naira amount for a USD value (gateway charges kobo = naira * 100). */
export function usdToNgnAmount(usd: number): number {
  return usdToNgn(usd)
}

// ---------------------------------------------------------------------------
// Charge quote — the single source of truth for the amount the gateway will
// charge. The checkout route converts the USD total with getMarketRate() on
// the server; this hook fetches that SAME rate (no-store) so the totals the
// shopper sees are byte-for-byte the totals Flutterwave shows. Never use the
// fx-store fallback (1600) on checkout surfaces — that was the "pay ₦167,625
// but the gateway says ₦173,655" bug.
// ---------------------------------------------------------------------------

export type ChargeQuote = { currency: string; rate: number; loading: boolean }

let chargeQuoteCache: { currency: string; rate: number; at: number } | null = null
let chargeQuoteInFlight: Promise<{ currency: string; rate: number }> | null = null

export async function fetchChargeQuote(force = false): Promise<{ currency: string; rate: number }> {
  if (!force && chargeQuoteCache && Date.now() - chargeQuoteCache.at < 30_000) {
    return { currency: chargeQuoteCache.currency, rate: chargeQuoteCache.rate }
  }
  if (chargeQuoteInFlight) return chargeQuoteInFlight
  chargeQuoteInFlight = (async () => {
    try {
      const res = await fetch("/api/marketplace/charge-quote", { cache: "no-store" })
      const d = await res.json().catch(() => null)
      const q = { currency: String(d?.currency || "").toUpperCase().slice(0, 3), rate: Number(d?.rate) || 0 }
      if (q.currency && q.rate > 0) {
        chargeQuoteCache = { ...q, at: Date.now() }
        return q
      }
    } catch {
      // fall through to cache/zero
    } finally {
      chargeQuoteInFlight = null
    }
    return chargeQuoteCache
      ? { currency: chargeQuoteCache.currency, rate: chargeQuoteCache.rate }
      : { currency: "", rate: 0 }
  })()
  return chargeQuoteInFlight
}

/** Live charge quote (payment currency + exact FX rate the checkout route
 *  will use). `loading` is true only until the first fetch settles. */
export function useChargeQuote(): ChargeQuote {
  const [q, setQ] = useState<ChargeQuote>(() =>
    chargeQuoteCache
      ? { currency: chargeQuoteCache.currency, rate: chargeQuoteCache.rate, loading: false }
      : { currency: "", rate: 0, loading: true }
  )
  useEffect(() => {
    let alive = true
    fetchChargeQuote().then((r) => {
      if (alive) setQ({ currency: r.currency, rate: r.rate, loading: false })
    })
    return () => {
      alive = false
    }
  }, [])
  return q
}

export { getLiveNgnRate, getLiveRate, usdToNgn }
