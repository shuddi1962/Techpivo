"use client"

import { formatMarketPrice, useMarketCurrency, useFxRate, type MarketCurrency } from "@/lib/marketplace-pricing"

// Storefront price label that follows the header USD/NGN switch in real
// time on every mount. Renders "$4.92" in USD mode, "₦7,872" in NGN mode
// (converted at the live rate).
//
// Checkout surfaces pin BOTH `currency` and `rate` to the charge quote
// (the exact amount the gateway will charge) so the shopper never sees one
// total and pays another. When omitted the shared FX store drives display.
export function MarketPrice({
  usd,
  className,
  title,
  rate,
  currency: currencyProp,
}: {
  usd: number | null | undefined
  className?: string
  title?: string
  rate?: number
  currency?: MarketCurrency
}) {
  const storeCurrency = useMarketCurrency()
  const storeRate = useFxRate(storeCurrency)
  const pinned = currencyProp != null && rate != null && Number.isFinite(rate) && rate > 0
  const currency = pinned ? currencyProp : storeCurrency
  const r = pinned ? rate : storeRate
  return (
    <span className={className} title={title}>
      {formatMarketPrice(usd, r, currency)}
    </span>
  )
}
