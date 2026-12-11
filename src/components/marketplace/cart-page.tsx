"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, Minus, Plus, RotateCcw, ShieldCheck, ShoppingCart, Trash2, Truck } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { getCart, removeFromCart, setQty, useMarketCart } from "@/lib/marketplace-cart"
import { openCheckout } from "@/lib/marketplace-events"
import { marketImage } from "@/lib/marketplace-images"
import { MarketPrice } from "./market-price"
import { useShippingOptions, useShippingCountry } from "@/lib/marketplace-shipping-client"
import { FREE_SHIP_THRESHOLD_USD } from "@/lib/marketplace-shipping"
import { useMarketCurrency, useLiveNgnRate, fetchChargeQuote } from "@/lib/marketplace-pricing"
import { CouponBox } from "./coupon-box"
import { readStoredCoupon, storeCoupon, validateCouponCode, type AppliedCoupon } from "@/lib/marketplace-coupon"

interface Row {
  id: string
  product_name: string
  product_image_url: string | null
  sale_price: number | null
  original_price: number | null
}

export function CartPage() {
  const cart = useMarketCart()
  const currency = useMarketCurrency()
  const ngnRate = useLiveNgnRate()
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  // Shared shipping country — identical to the checkout page so the CJ quote
  // (and the store fallback) is the same in cart and checkout.
  const shipCountry = useShippingCountry()

  // Cross-tab + same-tab cart changes flow through useMarketCart's store
  // (storage event + write notifications) - the page re-renders live, no
  // reload needed. A full window.location.reload() here used to flash the
  // whole site whenever another tab touched the cart.

  // Prewarm the charge quote so the checkout page opens with the rate
  // already resolved (no "Confirming today's rate..." pause).
  useEffect(() => {
    void fetchChargeQuote()
  }, [])

  // Load live product details for cart items so prices/names resolve correctly.
  useEffect(() => {
    const ids = cart.map((l) => l.id)
    if (ids.length === 0) {
      setRows([])
      setLoading(false)
      return
    }
    const supabase = createClient()
    supabase
      .from("affiliate_products")
      .select("id,product_name,product_image_url,sale_price,original_price")
      .in("id", ids)
      .eq("is_active", true)
      .then(({ data }) => {
        setRows((data || []) as Row[])
        setLoading(false)
      })
  }, [cart.length])

  // Cart line items resolved against live product prices (rows loaded from DB).
  const cartLines = useMemo(
    () =>
      cart
        .map((l) => ({ ...l, product: rows.find((r) => r.id === l.id) }))
        .filter((l) => l.product),
    [cart, rows]
  )
  const subtotal = cartLines.reduce(
    (s, l) => s + Number(l.product!.sale_price ?? l.product!.original_price ?? 0) * l.qty,
    0
  )

  // Promo / coupon code - applied here, in the checkout modal AND at payment.
  // The code persists across every surface (same localStorage key) and the
  // server re-validates + deducts before the gateway charge is created.
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null)
  useEffect(() => {
    const stored = readStoredCoupon()
    if (stored) setCoupon(stored)
  }, [])
  const applyCoupon = (c: AppliedCoupon | null) => {
    setCoupon(c)
    storeCoupon(c)
  }
  // Re-check the code whenever the basket value changes (a min-spend coupon
  // can stop qualifying) - the displayed discount always matches reality.
  useEffect(() => {
    const stored = readStoredCoupon()
    if (!stored || subtotal <= 0) return
    let alive = true
    validateCouponCode(stored.code, subtotal).then((res) => {
      if (!alive) return
      if (res.ok) {
        const next = { code: res.code, discountUsd: res.discountUsd }
        setCoupon(next)
        storeCoupon(next)
      } else {
        setCoupon(null)
        storeCoupon(null)
      }
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal])

  // Shipping lines sent to the quote endpoint (identical shape to checkout).
  const shipLines = useMemo(
    () => cart.map((l) => ({ product_id: l.id, variant_vid: (l.variant?.vid || ""), qty: l.qty })),
    [cart]
  )

  // Single source of truth for shipping — shared with the checkout page so the
  // quote is identical in cart and checkout (fixes the cart↔checkout mismatch).
  const { shownOptions, activePick, shipping } = useShippingOptions({
    lines: shipLines,
    country: shipCountry,
    subtotal,
  })

  const discountUsd = coupon ? Math.min(subtotal, coupon.discountUsd) : 0
  const totalUsd = Math.max(0, subtotal - discountUsd + shipping)
  // Free-shipping meter only when store Standard is actually selectable;
  // with supplier-courier-only options the flat promise would be a lie.
  const showFreeMeter = shownOptions.some((o) => o.id === "standard")

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-6 text-center text-sm text-slate-500">
        Loading your cart...
      </div>
    )
  }

  if (cartLines.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-6 text-center">
        <ShoppingCart className="h-10 w-10 text-slate-300 mx-auto mb-3" />
        <p className="font-bold text-[#0F172A] text-lg">Your cart is empty</p>
        <p className="text-sm text-slate-500 mt-1">Discover curated tech products below.</p>
        <Link href="/marketplace" className="inline-block mt-4 bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A] text-sm font-bold px-6 py-3 rounded-lg">
          Continue shopping
        </Link>
      </div>
    )
  }

  return (
    <div id="cart-page" className="cart-page grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="lg:col-span-8 bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-extrabold text-[#0F172A]">Your Cart ({cartLines.reduce((s, l) => s + l.qty, 0)})</h1>
          <Link href="/marketplace" className="text-sm text-[#B45309] font-semibold inline-flex items-center gap-1">
            <ArrowLeft className="h-4 w-4" /> Continue shopping
          </Link>
        </div>
        {!showFreeMeter ? (
          <div className="mb-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
            <p className="text-xs text-slate-600">
              <strong className="text-[#0F172A]">Live courier rates</strong> for your address — tracked, and one fee covers your whole order.
            </p>
          </div>
        ) : subtotal < FREE_SHIP_THRESHOLD_USD ? (
          <div className="mb-3 rounded-xl bg-[#FFFBEB] border border-[#FED7AA] p-3">
            <p className="text-xs text-slate-600">Add <MarketPrice usd={FREE_SHIP_THRESHOLD_USD - subtotal} className="font-bold text-[#0F172A]" /> more for <strong className="text-[#10B981]">FREE Standard shipping</strong></p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#FDEBD3]">
              <div className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#EF4444] transition-all" style={{ width: `${Math.min(100, Math.round((subtotal / FREE_SHIP_THRESHOLD_USD) * 100))}%` }} />
            </div>
          </div>
        ) : (
          <div className="mb-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3">
            <p className="text-xs font-semibold text-[#047857]">You unlocked FREE Standard shipping on this order.</p>
          </div>
        )}
        <div className="divide-y divide-[#E2E8F0]">
          {cartLines.map((l) => {
            const unit = Number(l.product!.sale_price ?? l.product!.original_price ?? 0)
            const key = `${l.id}::${l.variant?.vid || ""}`
            return (
              <div key={key} className="py-3 flex gap-3 sm:flex-col sm:gap-2">
                <Link href={`/marketplace/product/${l.id}`} className="w-20 h-20 sm:w-16 sm:h-16 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] overflow-hidden shrink-0">
                  {(l.variant?.image || l.product!.product_image_url) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={marketImage(l.variant?.image || l.product!.product_image_url || "")} alt={l.variant?.label ? `${l.product!.product_name} — ${l.variant.label}` : l.product!.product_name} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                  ) : null}
                </Link>
                <div className="flex-1 min-w-0">
                  <Link href={`/marketplace/product/${l.id}`} className="text-sm font-semibold text-[#0F172A] line-clamp-2 hover:text-[#B45309]">
                    {l.product!.product_name}
                  </Link>
                  {l.variant?.label && (
                    <p className="mt-0.5 inline-block rounded-full bg-[#FFF7ED] border border-[#FED7AA] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                      {l.variant.label}
                    </p>
                  )}
                  <p className="text-sm font-bold text-[#0F172A] mt-1"><MarketPrice usd={unit} /></p>
                  <div className="flex items-center justify-between mt-2 flex-wrap gap-2">
                    <div className="flex items-center border border-[#CBD5E1] rounded-lg overflow-hidden">
                      <button onClick={() => setQty(l.id, l.qty - 1, l.variant)} className="px-3 py-2 sm:px-2.5 hover:bg-slate-100" aria-label="Decrease quantity">
                        <Minus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </button>
                      <span className="w-10 sm:w-8 text-center text-sm font-bold tabular-nums">{l.qty}</span>
                      <button onClick={() => setQty(l.id, l.qty + 1, l.variant)} className="px-3 py-2 sm:px-2.5 hover:bg-slate-100" aria-label="Increase quantity">
                        <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </button>
                    </div>
                    <button onClick={() => removeFromCart(l.id, l.variant)} className="text-xs text-slate-400 hover:text-[#EF4444] inline-flex items-center gap-1" aria-label={`Remove ${l.product!.product_name}`}>
                      <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" /> Remove
                    </button>
                  </div>
                </div>
                <p className="text-sm font-extrabold text-[#0F172A] whitespace-nowrap sm:text-right"><MarketPrice usd={unit * l.qty} /></p>
              </div>
            )
          })}
        </div>
      </div>
      <div className="lg:col-span-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 sticky top-4 sm:sticky-top-4 space-y-2">
          <h2 className="font-bold text-[#0F172A]">Order summary</h2>
          <div className="flex justify-between text-sm text-slate-600">
            <span>Subtotal</span>
            <MarketPrice usd={subtotal} className="font-semibold text-[#0F172A]" />
          </div>
          <CouponBox subtotal={subtotal} coupon={coupon} onChange={applyCoupon} />
          {discountUsd > 0 && (
            <div className="flex justify-between text-sm text-[#047857]">
              <span>Discount{coupon ? ` (${coupon.code})` : ""}</span>
              <span className="font-semibold">-<MarketPrice usd={discountUsd} /></span>
            </div>
          )}
          <div className="flex justify-between text-sm text-slate-600">
            <span>Shipping{activePick ? ` (${activePick.name})` : ""}</span>
            {shipping === 0 ? (
              <span className="font-semibold text-[#0F172A]">FREE</span>
            ) : (
              <MarketPrice usd={shipping} className="font-semibold text-[#0F172A]" />
            )}
          </div>
          {shipping > 0 && showFreeMeter && <p className="text-[11px] text-slate-400">Free shipping on orders over <MarketPrice usd={FREE_SHIP_THRESHOLD_USD} />.</p>}
          <div className="border-t border-[#E2E8F0] pt-2 flex justify-between items-baseline">
            <span className="text-sm font-bold text-[#0F172A]">Total</span>
            <span className="text-right">
              <MarketPrice usd={totalUsd} className="block text-xl font-extrabold text-[#0F172A]" />
              <span className="block text-xs text-slate-500">Payment processed in USD</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => openCheckout()}
            className="block w-full bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A] text-sm font-bold py-3 rounded-lg mt-2"
          >
            Proceed to checkout
          </button>
          <Link href="/marketplace/checkout" className="block text-center text-xs text-slate-400 hover:text-slate-600">
            Or use the full checkout page
          </Link>
          <div className="flex items-center justify-center gap-1.5">
            {["VISA", "MASTERCARD", "VERVE"].map((b) => (
              <span key={b} className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-bold text-slate-500">{b}</span>
            ))}
          </div>
          <p className="text-[11px] text-slate-400 flex items-center gap-1 justify-center pt-1">
            <ShieldCheck className="h-3.5 w-3.5" /> Secure checkout · pay in USD
          </p>
          <div className="flex items-center justify-center gap-3 pt-1 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1"><Truck className="h-3.5 w-3.5 text-[#F59E0B]" /> Tracked delivery</span>
            <span className="inline-flex items-center gap-1"><RotateCcw className="h-3.5 w-3.5 text-[#F59E0B]" /> 30-day returns</span>
          </div>
        </div>
      </div>
    </div>
  )
}
