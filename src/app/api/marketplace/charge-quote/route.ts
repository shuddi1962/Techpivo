import { NextResponse } from "next/server"
import { getMarketRate } from "@/lib/fx"
import { resolvePaymentCurrency } from "@/lib/flutterwave"

// The EXACT charge quote the checkout route will use: payment currency +
// FX rate (admin manual overrides merged over the live feed). The checkout
// surfaces convert their totals with THIS rate, so the amount shown on the
// Pay button is byte-for-byte the amount the gateway charges — one FX
// source of truth instead of two drifting pipelines. Never cache: the
// admin can change the manual rate at any moment.
export async function GET() {
  try {
    const currency = await resolvePaymentCurrency()
    const quote = await getMarketRate(currency).catch(() => ({
      rate: currency === "USD" ? 1 : currency === "NGN" ? 1600 : 1,
    }))
    return NextResponse.json(
      { currency, rate: quote.rate, at: Date.now() },
      { headers: { "cache-control": "no-store, max-age=0" } }
    )
  } catch {
    return NextResponse.json({ error: "Quote unavailable." }, { status: 502 })
  }
}
