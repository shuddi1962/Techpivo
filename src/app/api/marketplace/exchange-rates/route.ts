import { NextResponse } from "next/server"
import { createPublicClient } from "@/lib/supabase/server"

// GET /api/marketplace/exchange-rates
// USD-base rates the storefront prices with. Rows in
// `marketplace_exchange_rates` are admin manual overrides (provider
// "manual") and always win over the automatic feed — saving a rate in
// Admin → Marketplace → Currency changes every price surface immediately.
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const supabase = createPublicClient()
    const { data } = await supabase
      .from("marketplace_exchange_rates")
      .select("quote_currency,rate,provider")
      .eq("base_currency", "USD")
      .limit(60)
    const manual: Record<string, number> = {}
    const providers: Record<string, string> = {}
    for (const row of data || []) {
      const code = String((row as { quote_currency?: string }).quote_currency || "").toUpperCase()
      const rate = Number((row as { rate?: number | string }).rate)
      if (!code || !Number.isFinite(rate) || rate <= 0) continue
      manual[code] = rate
      providers[code] = String((row as { provider?: string }).provider || "manual")
    }
    return NextResponse.json(
      { base: "USD", rates: manual, providers },
      { headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=300" } },
    )
  } catch {
    return NextResponse.json({ base: "USD", rates: {}, providers: {} })
  }
}
