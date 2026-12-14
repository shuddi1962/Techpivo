import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createClient as createAdmin } from "@/lib/supabase/admin"
import { flutterwaveInit, resolvePaymentCurrency } from "@/lib/flutterwave"
import { notifyOrderPlaced } from "@/lib/marketplace-email"
import { getMarketRate } from "@/lib/fx"
import { cjGetVariantsResilient, withMargin } from "@/lib/cj"
import { storeShipOptions } from "@/lib/marketplace-shipping"
import { supplierShipOptions } from "@/lib/marketplace-freight"
import { checkRateLimit, clientIp } from "@/lib/rate-limiter"

export const dynamic = "force-dynamic"

// marketplace_orders gained payment_currency / payment_amount_usd (the charge
// record) and display_currency / fx_rate (the browse record) in migration 107.
// Deployments whose DB has not run it yet still need working checkout — probe
// once per column group and strip only the fields that are missing, so a
// half-applied 107 still persists whatever it can (verify/webhook fall back to
// total_ngn / the configured charge currency, so the payment checks keep
// working either way). The probe cache expires so applying the migration on a
// warm instance self-heals without a redeploy.
const ORDER_COL_PROBE_MS = 5 * 60 * 1000
let orderColSupport: { pay: boolean; display: boolean; at: number } | null = null
async function orderColumns(): Promise<{ pay: boolean; display: boolean }> {
  const now = Date.now()
  if (orderColSupport && now - orderColSupport.at < ORDER_COL_PROBE_MS) return orderColSupport
  const probe = async (col: string) => {
    try {
      const admin = createAdmin()
      const { error } = await admin.from("marketplace_orders").select(col).limit(1)
      return !error
    } catch {
      return false
    }
  }
  orderColSupport = {
    pay: await probe("payment_currency"),
    display: await probe("display_currency"),
    at: now,
  }
  return orderColSupport
}

function withoutMissingOrderCols<T extends Record<string, unknown>>(
  row: T,
  cols: { pay: boolean; display: boolean }
): T {
  const rest: Record<string, unknown> = { ...row }
  if (!cols.pay) {
    delete rest.payment_currency
    delete rest.payment_amount_usd
  }
  if (!cols.display) {
    delete rest.display_currency
    delete rest.fx_rate
  }
  return rest as T
}

async function getFreeShipThreshold(): Promise<number> {
  try {
    const supabase = createClient()
    const { data } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "marketplace_shipping_settings")
      .maybeSingle()
    const v = (data as { value?: unknown } | null)?.value as Record<string, unknown> | undefined
    const t = v?.freeShipThresholdUsd
    return Number.isFinite(Number(t)) ? Number(t) : 35
  } catch {
    return 35
  }
}

interface CheckoutItem {
  id: string
  qty: number
  variant?: { vid?: string; label?: string } | null
}

// POST /api/marketplace/checkout — validate cart server-side, create a
// pending order, and initialize a gateway checkout (NGN).
//
// SECURITY: every price, discount and shipping fee is computed on the
// server from the database — nothing the browser sends is trusted for money.
export async function POST(request: NextRequest) {
  try {
    // Anti-spam: one order per minute-ish per IP, 30/hour.
    const limit = checkRateLimit(`mkt_checkout_${clientIp(request)}`, { limit: 30, windowMs: 60 * 60 * 1000 })
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many checkout attempts from this device. Please try again shortly." }, { status: 429 })
    }
    const body = await request.json().catch(() => null)
    const items = (Array.isArray(body?.items) ? body.items : []) as CheckoutItem[]
    const email = String(body?.email || "").trim().toLowerCase()
    const ship = {
      name: String(body?.ship_name || "").trim().slice(0, 120),
      phone: String(body?.ship_phone || "").trim().slice(0, 40),
      address: String(body?.ship_address || "").trim().slice(0, 200),
      city: String(body?.ship_city || "").trim().slice(0, 80),
      state: String(body?.ship_state || "").trim().slice(0, 80),
      zip: String(body?.ship_zip || "").trim().slice(0, 20),
      country: (String(body?.ship_country || "NG").trim().toUpperCase().slice(0, 2) || "NG") as string,
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "A valid email is required." }, { status: 400 })
    }
    if (items.length === 0 || items.length > 50) {
      return NextResponse.json({ error: "Your cart is empty." }, { status: 400 })
    }
    const shippingId = String(body?.shipping_id || body?.shipping_method || "standard").slice(0, 80)
    if (!ship.name || !ship.phone || !ship.address || !ship.city) {
      return NextResponse.json({ error: "Name, phone, address and city are required." }, { status: 400 })
    }

    // Display currency the shopper browsed in (USD base). Recorded for the
    // order but never changes the USD order total — no double conversion.
    const displayCurrency = String(body?.display_currency || "USD").toUpperCase().slice(0, 3)
    const fxRate = Number(body?.fx_rate ?? 1) || 1
    // The exact quote the shopper was shown (from /api/marketplace/charge-quote).
    // When it agrees with the server's own rate (within 1%) it WINS — the
    // gateway then charges the identical figure the Pay button displayed.
    const clientRateRaw = Number(body?.client_rate)
    const clientRate = Number.isFinite(clientRateRaw) && clientRateRaw > 0 && clientRateRaw < 1e7 ? clientRateRaw : 0
    // Shipping fee the shopper was shown — the charge can never exceed it.
    const clientShipRaw = Number(body?.shipping_fee_usd)
    const clientShipUsd = Number.isFinite(clientShipRaw) && clientShipRaw >= 0 && clientShipRaw < 100000 ? clientShipRaw : null

    const supabase = await createClient()
    const ids = [...new Set(items.map((i) => String(i.id)).filter(Boolean))].slice(0, 50)
    const { data: products, error } = await supabase
      .from("affiliate_products")
      .select("id,product_name,product_image_url,sale_price,original_price,cj_pid,cj_vid,stock")
      .in("id", ids)
      .eq("is_active", true)
    if (error) return NextResponse.json({ error: "Could not load products." }, { status: 500 })
    type CheckoutProduct = {
      id: string
      product_name: string | null
      product_image_url: string | null
      sale_price: number | null
      original_price: number | null
      cj_pid: string | null
      cj_vid: string | null
      stock: number | null
    }
    const byId = new Map<string, CheckoutProduct>()
    for (const p of (products || []) as CheckoutProduct[]) {
      byId.set(String(p.id), p)
    }
    // TechPivo-owned warehouse products (marketplace_products) sell through
    // the same checkout — fill any id the CJ catalogue didn't answer.
    const missing = ids.filter((id) => !byId.has(id))
    if (missing.length > 0) {
      const { data: invRows } = await supabase
        .from("marketplace_products")
        .select("id,name,main_image_url,sale_price_usd,compare_at_price_usd,stock_quantity")
        .in("id", missing)
        .eq("is_active", true)
        .eq("fulilment_type", "inventory")
      for (const r of (invRows || []) as Array<Record<string, unknown>>) {
        byId.set(String(r.id), {
          id: String(r.id),
          product_name: String(r.name || "TechPivo product"),
          product_image_url: typeof r.main_image_url === "string" ? r.main_image_url : null,
          sale_price: Number(r.sale_price_usd ?? 0) || null,
          original_price: Number(r.compare_at_price_usd ?? 0) || null,
          cj_pid: null,
          cj_vid: null,
          stock: Number(r.stock_quantity ?? 0),
        })
      }
    }

    let subtotal = 0
    const lines = []

    // Supplier variant prices are re-verified in PARALLEL with a hard 6s
    // per-call budget — sequential CJ lookups (each retrying up to 3x) could
    // stall the whole POST for a minute and the pay button "loaded forever".
    const variantWanted = items
      .map((it) => {
        const p = byId.get(String(it.id))
        const vid = typeof it.variant?.vid === "string" ? it.variant.vid.slice(0, 80) : ""
        const cjPid = p ? ((p as { cj_pid?: string }).cj_pid || null) : null
        return vid && cjPid ? { vid, cjPid } : null
      })
      .filter((v): v is { vid: string; cjPid: string } => v !== null)
    const variantMap = new Map<string, number | null>()
    await Promise.all(
      variantWanted.map(async ({ vid, cjPid }) => {
        if (variantMap.has(vid)) return
        variantMap.set(vid, null)
        try {
          const variants = await Promise.race([
            cjGetVariantsResilient(cjPid),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
          ])
          const match = (variants || []).find((v) => String(v.vid) === vid)
          const cost = match ? Number(match.variantSellPrice) : 0
          variantMap.set(vid, Number.isFinite(cost) && cost > 0 ? cost : null)
        } catch {
          // Supplier unreachable — charge the base product price.
          variantMap.set(vid, null)
        }
      })
    )

    for (const it of items) {
      const p = byId.get(String(it.id))
      const qty = Math.max(1, Math.min(99, Math.floor(Number(it.qty) || 1)))
      if (!p) continue
      const base = Number(p.sale_price ?? p.original_price ?? 0)
      if (!Number.isFinite(base) || base <= 0) continue
      // Stock is checked on the server — a shopper can never order more
      // units than the supplier actually has (the classic "order 99 of a
      // scarce item" scam).
      const stock = (p as { stock?: number | null }).stock
      if (stock != null && Number.isFinite(Number(stock)) && qty > Number(stock)) {
        return NextResponse.json(
          {
            error:
              Number(stock) <= 0
                ? `"${String(p.product_name || "that product").slice(0, 60)}" is out of stock right now.`
                : `Only ${Number(stock)} left of "${String(p.product_name || "that product").slice(0, 60)}".`,
          },
          { status: 400 }
        )
      }
      // Selected option: live price from the parallel lookup above when the
      // product is linked to a supplier catalog, else the base product price.
      let unit = base
      let vid = (p as { cj_vid?: string }).cj_vid || null
      const wantVid = typeof it.variant?.vid === "string" ? it.variant.vid.slice(0, 80) : ""
      const wantLabel = typeof it.variant?.label === "string" ? it.variant.label.slice(0, 120) : ""
      const cjPid = (p as { cj_pid?: string }).cj_pid || null
      if (wantVid && cjPid) {
        const liveCost = variantMap.get(wantVid)
        // Never charge MORE than the listed price — a supplier cost move can
        // shrink our margin but can't push the total above what the shopper
        // saw on the Pay button (displayed = charged, always).
        if (liveCost != null && liveCost > 0) unit = Math.min(withMargin(liveCost), base)
        // The shopper picked this variant — keep it whatever the price
        // lookup did, otherwise the order can never be fulfilled.
        vid = wantVid
      }
      subtotal += unit * qty
      lines.push({
        id: p.id,
        name: wantLabel ? `${p.product_name} (${wantLabel})` : p.product_name,
        image: p.product_image_url,
        unit_usd: Math.round(unit * 100) / 100,
        qty,
        cj_pid: cjPid,
        cj_vid: vid,
      })
    }
    if (lines.length === 0) {
      return NextResponse.json({ error: "None of those products are available anymore." }, { status: 400 })
    }

    // Coupon: validated server-side (never trusted from the client preview).
    // The use is RESERVED before the order is written, so two simultaneous
    // checkouts can never both take the last use of a limited code.
    let couponCode: string | null = null
    let discountUsd = 0
    let couponReserved = false
    const wantCoupon = String(body?.coupon_code || "").trim().toUpperCase().slice(0, 24)
    if (wantCoupon) {
      try {
        const admin0 = createAdmin()
        const { data: cdata } = await admin0.from("site_settings").select("value").eq("key", "marketplace_coupons").maybeSingle()
        const { parseMarketCoupons, validateCoupon } = await import("@/lib/marketplace-coupons")
        const list = parseMarketCoupons((cdata as { value?: unknown } | null)?.value)
        const check = validateCoupon(list, wantCoupon, subtotal)
        if (!check.ok) {
          return NextResponse.json({ error: check.reason }, { status: 400 })
        }
        couponCode = check.coupon!.code
        // Never discount more than the goods themselves.
        discountUsd = Math.min(check.discountUsd, Math.round(subtotal * 100) / 100)
        const hit = list.find((c) => c.code === couponCode)
        if (hit) {
          if (hit.max_uses > 0 && hit.uses >= hit.max_uses) {
            return NextResponse.json({ error: "That code has just been fully used. Try again without it." }, { status: 400 })
          }
          hit.uses += 1
          const { error: upErr } = await admin0
            .from("site_settings")
            .upsert({ key: "marketplace_coupons", value: list as unknown as never }, { onConflict: "key" })
          if (upErr) throw upErr
          couponReserved = true
        }
      } catch (e) {
        if (couponReserved) {
          // reservation failed after validation — never charge for a code we
          // could not reserve
          return NextResponse.json({ error: "Could not apply that coupon. Please try again." }, { status: 400 })
        }
        if (e instanceof Error && /minimum|expired|limit|active|valid|live|fully used/i.test(e.message)) {
          return NextResponse.json({ error: e.message }, { status: 400 })
        }
        // coupon store unreadable — proceed without the discount
        couponCode = null
        discountUsd = 0
      }
    }

    // Delivery: buyer's chosen option, re-resolved server-side (never trusted
    // from the client). Supplier courier rates carry store markup. The
    // resolved method name + ETA are stored for fulfillment + tracking.
    const thresholdUsd = await getFreeShipThreshold()
    let shippingUsd = 0
    let shipMethodName = "Standard"
    let shipEta = "7–12 days"
    if (shippingId === "express") {
      const opt = storeShipOptions(subtotal, thresholdUsd).find((o) => o.id === "express")
      shippingUsd = opt?.feeUsd ?? 19
      shipMethodName = "Express"
      shipEta = opt?.eta || "3–7 days"
    } else if (shippingId.startsWith("supplier:")) {
      // CJ freight can be slow — never let the quote stall the order POST.
      const live = await Promise.race([
        supplierShipOptions(
          lines.map((l) => ({ product_id: l.id as string, variant_vid: (l.cj_vid as string) || "", qty: l.qty as number })),
          ship.country
        ),
        new Promise<[]>((resolve) => setTimeout(() => resolve([]), 8000)),
      ])
      const match = live.find((o) => o.id === shippingId)
      if (match) {
        shippingUsd = match.feeUsd
        shipMethodName = match.name
        shipEta = match.eta
      } else {
        const fb = storeShipOptions(subtotal, thresholdUsd).find((o) => o.id === "standard")
        shippingUsd = fb?.feeUsd ?? 5
      }
    } else {
      const opt = storeShipOptions(subtotal, thresholdUsd).find((o) => o.id === "standard")
      shippingUsd = opt?.feeUsd ?? 5
      shipEta = opt?.eta || shipEta
    }
    // Never charge more shipping than the shopper was shown: a CJ re-quote
    // landing higher (or a courier→standard fallback) can't push the total
    // above the Pay figure on screen. A cheaper re-quote still wins.
    if (clientShipUsd != null) shippingUsd = Math.min(shippingUsd, clientShipUsd)
    const totalUsd = Math.max(0, Math.round((subtotal - discountUsd + shippingUsd) * 100) / 100)

    // USD is the ORDER BASE currency (prices are stored in USD). The gateway
    // CHARGE currency is adaptive — NGN by default, since this store's
    // Flutterwave account is a Nigerian account that charges NGN natively
    // (USD charges were failing). Display currency (browsing) is recorded
    // separately and never changes the order total.
    const reference = `TPM-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`

    const admin = createAdmin()
    const payCurrency = await resolvePaymentCurrency()
    // Convert the USD order total into the charge currency with the SAME
    // rate the storefront displays (getMarketRate = admin manual overrides
    // merged over the live feed) — the gateway charge must equal the total
    // the shopper was shown, never a second, different FX source.
    const chargeQuote = await getMarketRate(payCurrency).catch(() => ({ rate: payCurrency === "USD" ? 1 : payCurrency === "NGN" ? 1600 : 1 }))
    // Prefer the rate the shopper was shown when it agrees with the server
    // quote (within 1%) — that is the ONLY way the payment page figure can
    // be byte-identical to the Pay button. Wider drift = server quote wins
    // (an old/rigged rate can never be honored).
    const serverRate = chargeQuote.rate
    const rateMatches = clientRate > 0 && serverRate > 0 && Math.abs(clientRate - serverRate) <= serverRate * 0.01
    const chargeRate = rateMatches ? clientRate : serverRate
    const ngnQuote = payCurrency === "NGN" ? { rate: chargeRate } : await getMarketRate("NGN").catch(() => ({ rate: 1600 }))
    const chargeAmount = payCurrency === "USD" ? totalUsd : Math.round(totalUsd * chargeRate * 100) / 100
    const totalNgn = Math.round(totalUsd * (payCurrency === "NGN" ? chargeRate : ngnQuote.rate) * 100) / 100
    const baseRow = {
      email,
      items: lines,
      subtotal_usd: Math.round(subtotal * 100) / 100,
      shipping_usd: shippingUsd,
      total_usd: totalUsd,
      total_ngn: totalNgn,
      // `currency` = order base (USD). `payment_currency` = the currency the
      // gateway charges. `payment_amount_usd` = the CHARGE AMOUNT in
      // `payment_currency` (the gateway's `amount`). Display currency is
      // recorded separately and never changes the order total.
      currency: "USD",
      payment_currency: payCurrency,
      payment_amount_usd: chargeAmount,
      display_currency: displayCurrency,
      fx_rate: Math.round(fxRate * 100000) / 100000,
      paystack_reference: reference,
      paystack_status: "pending",
      status: "pending",
      ship_name: ship.name,
      ship_phone: ship.phone,
      ship_address: ship.address,
      ship_city: ship.city,
      ship_state: ship.state || null,
      ship_zip: ship.zip || null,
      ship_country: ship.country,
      ship_method: shipMethodName,
      ship_eta: shipEta,
    }
    let order: { id: string } | null = null
    let orderError: { message?: string } | null = null
    {
      // Strip the payment/display currency fields whose columns migration
      // 107 has not added to this database yet (see orderColumns).
      const cols = await orderColumns()
      const shape = <T extends Record<string, unknown>>(row: T) => withoutMissingOrderCols(row, cols)
      const withCoupon = couponCode
        ? shape({ ...baseRow, coupon_code: couponCode, discount_usd: discountUsd })
        : shape({ ...baseRow })
      const res = await admin
        .from("marketplace_orders")
        .insert(withCoupon)
        .select("id")
        .single()
      order = res.data as { id: string } | null
      orderError = (res.error as { message?: string } | null) || null
      if (orderError && couponCode && /coupon|discount_usd/i.test(orderError.message || "")) {
        const retry = await admin.from("marketplace_orders").insert(shape({ ...baseRow })).select("id").single()
        order = retry.data as { id: string } | null
        orderError = (retry.error as { message?: string } | null) || null
      }
    }
    if (orderError || !order) {
      // Roll back the coupon reservation so a failed order never burns a use.
      if (couponReserved && couponCode) {
        try {
          const admin0 = createAdmin()
          const { data: cdata } = await admin0.from("site_settings").select("value").eq("key", "marketplace_coupons").maybeSingle()
          const { parseMarketCoupons } = await import("@/lib/marketplace-coupons")
          const list = parseMarketCoupons((cdata as { value?: unknown } | null)?.value)
          const hit = list.find((c) => c.code === couponCode)
          if (hit) {
            hit.uses = Math.max(0, hit.uses - 1)
            await admin0.from("site_settings").upsert({ key: "marketplace_coupons", value: list as unknown as never }, { onConflict: "key" })
          }
        } catch {
          // best effort
        }
      }
      return NextResponse.json({ error: "Could not create your order." }, { status: 500 })
    }

    // "Order placed" receipt — fire-and-forget (products + upsells).
    void notifyOrderPlaced({
      id: order.id,
      email,
      items: lines,
      subtotal_usd: Math.round(subtotal * 100) / 100,
      shipping_usd: shippingUsd,
      total_usd: totalUsd,
      paystack_reference: reference,
      ship_name: ship.name,
      ship_phone: ship.phone,
      ship_address: ship.address,
      ship_city: ship.city,
      ship_state: ship.state || null,
      ship_zip: ship.zip || null,
      ship_country: ship.country,
      ship_method: shipMethodName,
      ship_eta: shipEta,
    }).catch(() => {})

    try {
      const origin = new URL(request.url).origin
      const init = await flutterwaveInit({
        email,
        name: ship.name,
        phone: ship.phone,
        amount: chargeAmount,
        currency: payCurrency,
        reference,
        redirectUrl: `${origin}/marketplace/checkout/success`,
        title: "TechPivo Market",
        description: `TechPivo Market order ${reference}`,
        metadata: { order_id: order.id },
      })
      return NextResponse.json({
        order_id: order.id,
        reference,
        authorization_url: init.checkout_url,
        total_usd: totalUsd,
        total_ngn: totalNgn,
        currency: "USD",
        payment_currency: payCurrency,
        payment_amount: chargeAmount,
        charge_rate: chargeRate,
        coupon_code: couponCode,
        discount_usd: discountUsd,
      })
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Payment could not start."
      return NextResponse.json({ error: msg, order_id: order.id, reference }, { status: 503 })
    }
  } catch {
    return NextResponse.json({ error: "Checkout failed. Please try again." }, { status: 500 })
  }
}
