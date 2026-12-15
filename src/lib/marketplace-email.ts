// Marketplace order emails (server-side only).
// Buyer + seller notifications for the full order lifecycle: placed, paid,
// processing, shipped, tracking, in transit, out for delivery, delivered,
// exceptions, cancellations and refunds. Sent fire-and-forget - failures
// never break the payment/fulfilment flow, they only log.
//
// Every order email embeds WHAT THE SHOPPER BOUGHT (product photos + rows)
// and a small product-UPSELL block ("You may also like") pulled from the
// admin-curated recommendations / live promo catalogue.

import { sendBrandedEmail, MARKET_LOGO_URL } from "@/lib/email"
import { createClient } from "@/lib/supabase/admin"
import { sanitizeStore, MARKET_STORE_DEFAULTS } from "@/lib/marketplace-store"
import { escapeHtml } from "@/lib/markdown"
import { marketImage } from "@/lib/marketplace-images"

export interface NotifyLine {
  id?: string | null
  name?: string | null
  qty?: number
  unit_usd?: number
  image?: string | null
}

interface NotifyOrder {
  id: string
  email: string
  items?: NotifyLine[]
  subtotal_usd?: number | string | null
  shipping_usd?: number | string | null
  total_usd?: number | string | null
  paystack_reference?: string | null
  ship_name?: string | null
  ship_phone?: string | null
  ship_address?: string | null
  ship_city?: string | null
  ship_state?: string | null
  ship_zip?: string | null
  ship_country?: string | null
  ship_method?: string | null
  ship_eta?: string | null
  cj_order_id?: string | null
}

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://techpivo.com").replace(/\/$/, "")
const PLACEHOLDER = "https://images.pexels.com/photos/3184465/pexels-photo-3184465.jpeg?auto=compress&cs=tinysrgb&w=300"

async function storeEmail(): Promise<string> {
  try {
    const supabase = createClient()
    const { data } = await supabase.from("site_settings").select("value").eq("key", "marketplace_store").maybeSingle()
    return sanitizeStore((data as { value?: unknown } | null)?.value).email || MARKET_STORE_DEFAULTS.email
  } catch {
    return MARKET_STORE_DEFAULTS.email
  }
}

const money = (v: number | string | null | undefined, prefix: string) => {
  const n = Number(v)
  return `${prefix}${Number.isFinite(n) ? n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"}`
}

function imageUrl(raw: string | null | undefined): string {
  if (!raw) return PLACEHOLDER
  const u = String(raw)
  const abs = /^https?:\/\//i.test(u) ? u : `${SITE}${u.startsWith("/") ? u : "/" + u}`
  // Serve product photos through our own cached image proxy (marketImage
  // encodes the opaque ?t= reference): first-party URLs survive Gmail's
  // image proxy + supplier-CDN hotlink protection - raw cjdropshipping.com
  // images showed as broken alt text in the inbox. Hosts the proxy does not
  // allow pass through untouched.
  const proxied = marketImage(abs)
  return proxied.startsWith("/") ? `${SITE}${proxied}` : proxied
}

function itemsRows(items: NotifyLine[]): string {
  return (Array.isArray(items) ? items : [])
    .map((it) => {
      const qty = Math.max(1, Number(it.qty) || 1)
      const line = Number(it.unit_usd || 0) * qty
      const img = imageUrl(it.image)
      const alt = escapeHtml(String(it.name || "Product"))
      return `
      <tr style="border-bottom:1px solid #EEF2F7;">
        <td style="width:72px;padding:12px 12px 12px 0;text-align:center;">
          <img src="${img}" alt="${alt}" width="60" height="60" style="display:block;width:60px;height:60px;border-radius:10px;object-fit:cover;background:#F1F5F9;border:1px solid #E2E8F0;" />
        </td>
        <td style="padding:12px 0;vertical-align:middle;">
          <div style="font-weight:600;color:#0F172A;font-size:14px;line-height:1.4;">${escapeHtml(String(it.name || "Item"))}</div>
          <div style="font-size:12px;color:#94A3B8;">Qty ${qty}</div>
        </td>
        <td align="right" style="padding:12px 0;vertical-align:middle;font-weight:700;color:#0F172A;font-size:14px;">
          $${line.toFixed(2)}
        </td>
      </tr>`
    })
    .join("")
}

/** Full "What you ordered" table block ({{items_html}} + built-in body). */
function orderItemsTable(items: NotifyLine[]): string {
  if (!Array.isArray(items) || items.length === 0) return ""
  return `<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:16px 0;border:1px solid #EEF2F7;border-radius:12px;overflow:hidden;">
    <tr style="background:#F8FAFC;">
      <th style="padding:10px 0;text-align:center;color:#64748B;font-size:11px;font-weight:700;text-transform:uppercase;">Product</th>
      <th style="padding:12px 0;color:#64748B;font-size:11px;font-weight:700;text-transform:uppercase;text-align:left;">Item</th>
      <th style="padding:12px 0;color:#64748B;font-size:11px;font-weight:700;text-transform:uppercase;text-align:right;">Amount</th>
    </tr>
    ${itemsRows(items)}
  </table>`
}

function addressBlock(o: NotifyOrder): string {
  const parts = [o.ship_name, o.ship_address, [o.ship_city, o.ship_state, o.ship_zip].filter(Boolean).join(" "), o.ship_country, o.ship_phone]
    .filter(Boolean)
    .map((p) => escapeHtml(String(p)))
    .join("<br>")
  return parts || "—"
}

// ---------------------------------------------------------------------------
// Product upsells ("You may also like") - admin-curated recommendations
// first, topped up from live promo price-cuts, then best-sellers.
// ---------------------------------------------------------------------------
interface UpsellProduct {
  id: string
  name: string
  image: string | null
  price: number | null
  oldPrice: number | null
}

async function fetchUpsells(excludeIds: string[]): Promise<UpsellProduct[]> {
  const admin = createClient()
  const picked = new Map<string, UpsellProduct>()
  const exclude = new Set(excludeIds.filter(Boolean).map(String))
  const want = 4
  const add = (rows: Array<{ id: string; product_name?: string | null; name?: string | null; product_image_url?: string | null; main_image_url?: string | null; sale_price?: number | null; sale_price_usd?: number | null; original_price?: number | null; compare_at_price_usd?: number | null }>) => {
    for (const r of rows || []) {
      if (picked.size >= want) break
      const id = String(r.id)
      if (exclude.has(id) || picked.has(id)) continue
      picked.set(id, {
        id,
        name: String(r.product_name || r.name || "Product"),
        image: r.product_image_url || r.main_image_url || null,
        price: Number(r.sale_price ?? r.sale_price_usd ?? 0) || null,
        oldPrice: Number(r.original_price ?? r.compare_at_price_usd ?? 0) || null,
      })
    }
  }
  try {
    // 1) admin-curated pairs for the purchased products
    const wantedIds = [...exclude].slice(0, 20)
    if (wantedIds.length) {
      const { data: recs } = await admin
        .from("marketplace_recommendations")
        .select("recommended_id")
        .in("primary_id", wantedIds)
        .eq("is_active", true)
        .limit(want * 2)
      const recIds = (recs || []).map((r: { recommended_id: string }) => String(r.recommended_id))
      if (recIds.length) {
        const { data: prods } = await admin
          .from("affiliate_products")
          .select("id,product_name,product_image_url,sale_price,original_price")
          .in("id", recIds)
          .eq("is_active", true)
          .limit(want)
        add((prods || []) as never[])
      }
    }
    // 2) live promo price-cuts (real deals make the best cross-sell)
    if (picked.size < want) {
      const nowIso = new Date().toISOString()
      const { data: promos } = await admin
        .from("marketplace_product_promos")
        .select("product_id,pct")
        .gt("ends_at", nowIso)
        .order("pct", { ascending: false })
        .limit(want * 3)
      const promoIds = (promos || [])
        .map((r: { product_id: string }) => String(r.product_id))
        .filter((id: string) => !exclude.has(id) && !picked.has(id))
      if (promoIds.length) {
        const { data: prods } = await admin
          .from("affiliate_products")
          .select("id,product_name,product_image_url,sale_price,original_price")
          .in("id", promoIds.slice(0, want * 2))
          .eq("is_active", true)
          .limit(want)
        add((prods || []) as never[])
      }
    }
    // 3) best-sellers top-up
    if (picked.size < want) {
      const { data: prods } = await admin
        .from("affiliate_products")
        .select("id,product_name,product_image_url,sale_price,original_price")
        .eq("is_active", true)
        .order("clicks", { ascending: false, nullsFirst: false })
        .limit(want + 5)
      add((prods || []) as never[])
    }
  } catch {
    // upsells are optional decoration - never block the send
  }
  return [...picked.values()].slice(0, want)
}

/** "You may also like" 2x2 product grid ({{upsell_html}} + extraHtml). */
function upsellGrid(products: UpsellProduct[]): string {
  if (!products.length) return ""
  const cellHtml = products.map((p) => {
    const href = `${SITE}/marketplace/product/${p.id}`
    const img = imageUrl(p.image)
    const strike = p.oldPrice && p.price && p.oldPrice > p.price * 1.02
      ? `<span style="color:#94A3B8;font-size:11px;text-decoration:line-through;margin-right:6px;">$${Number(p.oldPrice).toFixed(2)}</span>`
      : ""
    return `<td width="50%" style="padding:6px;vertical-align:top;">
      <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;background:#FFFFFF;">
        <tr><td style="padding:0;">
          <a href="${href}" style="text-decoration:none;">
            <img src="${img}" alt="${escapeHtml(p.name)}" width="240" style="display:block;width:100%;height:110px;object-fit:cover;background:#F1F5F9;" />
          </a>
        </td></tr>
        <tr><td style="padding:10px 12px 12px;">
          <a href="${href}" style="color:#0A1628;font-size:12.5px;font-weight:600;line-height:1.35;text-decoration:none;display:block;max-height:34px;overflow:hidden;">${escapeHtml(p.name.slice(0, 60))}</a>
          <div style="margin-top:6px;">${strike}<strong style="color:#FF6B00;font-size:14px;">${p.price != null ? `$${Number(p.price).toFixed(2)}` : ""}</strong></div>
          <a href="${href}" style="display:inline-block;margin-top:8px;background:#FFF1E6;color:#FF6B00;font-size:11px;font-weight:700;border-radius:8px;padding:6px 12px;text-decoration:none;">View &rarr;</a>
        </td></tr>
      </table>
    </td>`
  })
  const trs: string[] = []
  for (let i = 0; i < cellHtml.length; i += 2) {
    trs.push(`<tr>${cellHtml.slice(i, i + 2).join("")}</tr>`)
  }
  return `
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:18px 0 4px;border-top:1px solid #EEF2F7;padding-top:16px;">
    <tr><td style="padding:14px 0 8px;">
      <p style="margin:0;font-size:13px;font-weight:800;color:#0A1628;text-transform:uppercase;letter-spacing:1px;">You may also like</p>
    </td></tr>
    ${trs.join("")}
  </table>`
}

function orderVars(order: NotifyOrder, extra?: Record<string, string>): Record<string, string> {
  const reference = String(order.paystack_reference || "").trim() || order.id.slice(0, 8)
  const trackUrl = `${SITE}/marketplace/track?reference=${encodeURIComponent(reference)}&email=${encodeURIComponent(order.email)}`
  return {
    name: order.ship_name || "",
    reference,
    total: money(order.total_usd, "$"),
    email: order.email,
    tracking_url: trackUrl,
    year: String(new Date().getFullYear()),
    unsubscribe_url: `${SITE}/unsubscribe?email=${encodeURIComponent(order.email)}`,
    ...(extra || {}),
  }
}

/**
 * "Order placed" receipt - sent when the checkout creates the order row
 * (before payment). Shows the products the shopper ordered + upsells.
 */
export async function notifyOrderPlaced(order: NotifyOrder): Promise<void> {
  try {
    const reference = String(order.paystack_reference || "").trim() || order.id.slice(0, 8)
    const trackUrl = `${SITE}/marketplace/track?reference=${encodeURIComponent(reference)}&email=${encodeURIComponent(order.email)}`
    const itemsHtml = orderItemsTable(order.items || [])
    const upsells = await fetchUpsells((order.items || []).map((i) => String(i.id || "")).filter(Boolean))
    const upsellHtml = upsellGrid(upsells)
    const content = [
      `<p>Hi${order.ship_name ? ` ${escapeHtml(order.ship_name)}` : ""}, we received your order <strong style="color:#0A1628;">${escapeHtml(reference)}</strong>. Complete your payment and we'll start preparing it right away.</p>`,
      itemsHtml,
      `<p>Subtotal: <strong style="color:#0A1628;">${money(order.subtotal_usd, "$")}</strong><br>Shipping: <strong style="color:#0A1628;">${money(order.shipping_usd, "$")}</strong><br>Total to pay: <strong style="color:#FF6B00;">${money(order.total_usd, "$")}</strong></p>`,
      `<p style="color:#64748B;font-size:13px;">Keep your reference <strong style="color:#0A1628;">${escapeHtml(reference)}</strong> - you'll need it to track the order.</p>`,
    ].join("")
    await sendBrandedEmail({
      to: order.email,
      subject: `We received your order ${reference} — TechPivo Market`,
      title: "We received your order!",
      badge: "Order received",
      preheader: `Order ${reference} is reserved - complete payment to confirm.`,
      bodyHtml: content,
      extraHtml: upsellHtml,
      cta: { label: "View your order", url: trackUrl },
      footerNote: "Questions? Reply to this email and our team will help.",
      logoUrl: MARKET_LOGO_URL,
      eventType: "order_placed",
      vars: orderVars(order, {
        title: "We received your order!",
        content,
        items_html: itemsHtml,
        upsell_html: upsellHtml,
        cta_label: "View your order",
        cta_url: trackUrl,
        footer_note: "Questions? Reply to this email and our team will help.",
        preheader: `Order ${reference} is reserved - complete payment to confirm.`,
      }),
    })
  } catch {
    // buyer mail best-effort
  }
}

/** Payment failed - shopper must retry (verify/webhook failure paths). */
export async function notifyPaymentFailed(order: NotifyOrder, reason?: string): Promise<void> {
  try {
    const reference = String(order.paystack_reference || "").trim() || order.id.slice(0, 8)
    const itemsHtml = orderItemsTable(order.items || [])
    const retryUrl = `${SITE}/marketplace/track?reference=${encodeURIComponent(reference)}&email=${encodeURIComponent(order.email)}`
    const content = [
      `<p>Hi${order.ship_name ? ` ${escapeHtml(order.ship_name)}` : ""}, we couldn't confirm the payment for order <strong style="color:#0A1628;">${escapeHtml(reference)}</strong>${reason ? ` (${escapeHtml(reason)})` : ""}.</p>`,
      itemsHtml,
      `<p>No money was captured (or it will be reversed automatically). You can retry the payment to keep your items reserved.</p>`,
    ].join("")
    await sendBrandedEmail({
      to: order.email,
      subject: `Payment problem with order ${reference} — TechPivo Market`,
      title: "Payment not completed",
      badge: "Action needed",
      preheader: `We couldn't confirm payment for order ${reference}.`,
      bodyHtml: content,
      cta: { label: "Complete your payment", url: retryUrl },
      footerNote: "If you keep having trouble, reply to this email and we'll help.",
      logoUrl: MARKET_LOGO_URL,
      eventType: "payment_failed",
      vars: orderVars(order, {
        title: "Payment not completed",
        content,
        items_html: itemsHtml,
        upsell_html: "",
        cta_label: "Complete your payment",
        cta_url: retryUrl,
        footer_note: "If you keep having trouble, reply to this email and we'll help.",
        preheader: `We couldn't confirm payment for order ${reference}.`,
      }),
    })
  } catch {
    // best-effort
  }
}

/** Payment received - the main buyer confirmation + seller alert. */
export async function notifyMarketplacePaid(order: NotifyOrder): Promise<void> {
  try {
    const reference = String(order.paystack_reference || "").trim() || order.id.slice(0, 8)
    const trackUrl = `${SITE}/marketplace/track?reference=${encodeURIComponent(reference)}&email=${encodeURIComponent(order.email)}`
    const itemsHtml = orderItemsTable(order.items || [])
    const upsells = await fetchUpsells((order.items || []).map((i) => String(i.id || "")).filter(Boolean))
    const upsellHtml = upsellGrid(upsells)
    const method = [order.ship_method, order.ship_eta].filter(Boolean).join(" · ")
    const itemCount = Array.isArray(order.items) ? order.items.length : 0

    // 1. Buyer confirmation — products they bought + upsells
    try {
      const content = [
        `<p>Hi${order.ship_name ? ` ${escapeHtml(order.ship_name)}` : ""}, your payment was successful and your order is now being prepared.</p>`,
        itemsHtml,
        `<p>Subtotal: <strong style="color:#0A1628;">${money(order.subtotal_usd, "$")}</strong><br>Shipping${method ? ` (${escapeHtml(method)})` : ""}: <strong style="color:#0A1628;">${money(order.shipping_usd, "$")}</strong><br>Total charged: <strong style="color:#FF6B00;">${money(order.total_usd, "$")}</strong></p>`,
        `<p>Deliver to:<br>${addressBlock(order)}</p>`,
        `<p style="color:#64748B;font-size:13px;">Your tracking number appears on the tracking page once our fulfillment partner ships your parcel${order.ship_eta ? ` (ETA ${escapeHtml(order.ship_eta)})` : ""}. Keep your reference <strong style="color:#0A1628;">${escapeHtml(reference)}</strong>.</p>`,
      ].join("")
      await sendBrandedEmail({
        to: order.email,
        subject: `Payment received for order ${reference} — TechPivo Market`,
        title: "Payment received — thank you!",
        badge: "Payment confirmed",
        preheader: `Your TechPivo Market order ${reference} is confirmed with ${itemCount} item${itemCount === 1 ? "" : "s"}.`,
        bodyHtml: content,
        extraHtml: upsellHtml,
        cta: { label: "Track your order", url: trackUrl },
        footerNote: "Questions? Reply to this email and our team will help.",
        logoUrl: MARKET_LOGO_URL,
        eventType: "payment_successful",
        vars: orderVars(order, {
          title: "Payment received — thank you!",
          content,
          items_html: itemsHtml,
          upsell_html: upsellHtml,
          cta_label: "Track your order",
          cta_url: trackUrl,
          footer_note: "Questions? Reply to this email and our team will help.",
          preheader: `Your TechPivo Market order ${reference} is confirmed with ${itemCount} item${itemCount === 1 ? "" : "s"}.`,
          items: String(itemCount),
        }),
      })
    } catch {
      // buyer mail best-effort
    }

    // 2. Seller/admin alert (fulfill from the dashboard when CJ needs a hand)
    try {
      const admin = await storeEmail()
      const content = [
        `<p><strong style="color:#0A1628;">${escapeHtml(reference)}</strong> · ${money(order.total_usd, "$")} · ${escapeHtml(order.email)}</p>`,
        itemsHtml,
        `<p>Ship to:<br>${addressBlock(order)}</p>`,
        `<p style="color:#64748B;font-size:13px;">Fulfillment: ${order.cj_order_id ? `sent to CJ (${escapeHtml(order.cj_order_id)})` : "<strong style=\"color:#B45309;\">MANUAL ACTION NEEDED</strong> — open Admin → Marketplace → Orders and press Retry."}</p>`,
      ].join("")
      await sendBrandedEmail({
        to: admin,
        subject: `New paid order ${reference} — ${money(order.total_usd, "$")}`,
        title: "New paid order",
        badge: "New order",
        preheader: `Paid order ${reference} needs ${order.cj_order_id ? "no action (sent to CJ)" : "fulfillment attention"}.`,
        bodyHtml: content,
        cta: { label: "Open orders", url: `${SITE}/admin/marketplace` },
        footerNote: "TechPivo Market order notification.",
        logoUrl: MARKET_LOGO_URL,
        eventType: "seller_order_notification",
        vars: orderVars(order, {
          title: "New paid order",
          content,
          items_html: itemsHtml,
          upsell_html: "",
          cta_label: "Open orders",
          cta_url: `${SITE}/admin/marketplace`,
          footer_note: "TechPivo Market order notification.",
          preheader: `Paid order ${reference} needs ${order.cj_order_id ? "no action (sent to CJ)" : "fulfillment attention"}.`,
        }),
      })
    } catch {
      // admin mail best-effort
    }
  } catch {
    // never break the payment flow
  }
}

export type NotifyOrderStatusKind =
  | "processing"
  | "fulfilled"
  | "tracking_available"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "delivery_exception"
  | "cancelled"
  | "refund_initiated"
  | "refund_completed"

const STATUS_META: Record<NotifyOrderStatusKind, { event: string; subject: string; title: string; badge: string; ctaLabel: string }> = {
  processing: {
    event: "order_processing",
    subject: "Your order {{ref}} is being prepared — TechPivo Market",
    title: "We're preparing your order",
    badge: "Preparing your order",
    ctaLabel: "Track your order",
  },
  fulfilled: {
    event: "order_shipped",
    subject: "Your order {{ref}} has shipped — TechPivo Market",
    title: "Your order is on its way!",
    badge: "On the way",
    ctaLabel: "Track your order",
  },
  tracking_available: {
    event: "tracking_available",
    subject: "Tracking is live for order {{ref}} — TechPivo Market",
    title: "Your tracking is live",
    badge: "Tracking live",
    ctaLabel: "Track your parcel",
  },
  in_transit: {
    event: "in_transit",
    subject: "Order {{ref}} is on the move — TechPivo Market",
    title: "Your parcel is on the move",
    badge: "In transit",
    ctaLabel: "Follow your parcel",
  },
  out_for_delivery: {
    event: "out_for_delivery",
    subject: "Order {{ref}} is out for delivery — TechPivo Market",
    title: "Out for delivery today",
    badge: "Out for delivery",
    ctaLabel: "Track your parcel",
  },
  delivered: {
    event: "delivered",
    subject: "Order {{ref}} delivered — enjoy! — TechPivo Market",
    title: "Delivered — enjoy!",
    badge: "Delivered",
    ctaLabel: "Rate your order",
  },
  delivery_exception: {
    event: "delivery_exception",
    subject: "Delivery update needed for order {{ref}} — TechPivo Market",
    title: "Delivery needs attention",
    badge: "Delivery issue",
    ctaLabel: "Get help",
  },
  cancelled: {
    event: "order_cancelled",
    subject: "Order {{ref}} cancelled — TechPivo Market",
    title: "Order cancelled",
    badge: "Order cancelled",
    ctaLabel: "Continue shopping",
  },
  refund_initiated: {
    event: "refund_initiated",
    subject: "Your refund for order {{ref}} has started — TechPivo Market",
    title: "Your refund has started",
    badge: "Refund started",
    ctaLabel: "View order",
  },
  refund_completed: {
    event: "refund_completed",
    subject: "Refund completed for order {{ref}} — TechPivo Market",
    title: "Your refund is complete",
    badge: "Refund complete",
    ctaLabel: "Continue shopping",
  },
}

/** Order lifecycle notifications - sent by the CJ order-status sync (and any
 *  future carrier webhook) when an order moves. Tracking is live from CJ, so
 *  the email carries the real number + tracking link. */
export async function notifyOrderStatus(input: {
  email: string
  reference: string
  name?: string | null
  status: NotifyOrderStatusKind
  trackNumber?: string | null
  trackingUrl?: string | null
  totalUsd?: number | string | null
  items?: NotifyLine[]
}): Promise<void> {
  try {
    const meta = STATUS_META[input.status] || STATUS_META.processing
    const reference = input.reference
    const trackUrl = `${SITE}/marketplace/track?reference=${encodeURIComponent(reference)}&email=${encodeURIComponent(input.email)}`
    const trackingLine = input.trackNumber
      ? `<p>Tracking number: <strong style="color:#0A1628;">${escapeHtml(input.trackNumber)}</strong>${input.trackingUrl ? ` &middot; <a href="${escapeHtml(input.trackingUrl)}" style="color:#FF6B00;">Track with the carrier</a>` : ""}</p>`
      : ""
    const bodyByStatus: Record<NotifyOrderStatusKind, string> = {
      processing: [
        `<p>Hi${input.name ? ` ${escapeHtml(input.name)}` : ""}, your order ${escapeHtml(reference)} is being prepared by our fulfillment partner.</p>`,
        `<p>We'll email you the moment it ships.</p>`,
      ].join(""),
      fulfilled: [
        `<p>Hi${input.name ? ` ${escapeHtml(input.name)}` : ""}, great news - our fulfillment partner has shipped your order.</p>`,
        trackingLine,
        `<p>Follow every step on the tracking page - it updates automatically as the parcel moves.</p>`,
      ].join(""),
      tracking_available: [
        `<p>Hi${input.name ? ` ${escapeHtml(input.name)}` : ""}, tracking is now live for order ${escapeHtml(reference)}.</p>`,
        trackingLine,
      ].join(""),
      in_transit: [
        `<p>Hi${input.name ? ` ${escapeHtml(input.name)}` : ""}, your parcel for order ${escapeHtml(reference)} is on the move.</p>`,
        trackingLine,
      ].join(""),
      out_for_delivery: [
        `<p>Hi${input.name ? ` ${escapeHtml(input.name)}` : ""}, your order ${escapeHtml(reference)} is out for delivery - keep an eye out today.</p>`,
        trackingLine,
      ].join(""),
      delivered: [
        `<p>Hi${input.name ? ` ${escapeHtml(input.name)}` : ""}, your order ${escapeHtml(reference)} has been delivered.</p>`,
        trackingLine,
        `<p>We hope you love it. Questions or issues? Just reply to this email.</p>`,
      ].join(""),
      delivery_exception: [
        `<p>Hi${input.name ? ` ${escapeHtml(input.name)}` : ""}, there's a delivery update that needs your attention for order ${escapeHtml(reference)}.</p>`,
        trackingLine,
        `<p>Reply to this email and our team will sort it out with the carrier.</p>`,
      ].join(""),
      cancelled: [
        `<p>Hi${input.name ? ` ${escapeHtml(input.name)}` : ""}, your order ${escapeHtml(reference)} was cancelled.</p>`,
        `<p>Any captured payment is refunded to the original payment method. Reply to this email if you need help.</p>`,
      ].join(""),
      refund_initiated: [
        `<p>Hi${input.name ? ` ${escapeHtml(input.name)}` : ""}, we've started the refund for order ${escapeHtml(reference)}.</p>`,
        `<p>It usually lands on the original payment method within a few business days.</p>`,
      ].join(""),
      refund_completed: [
        `<p>Hi${input.name ? ` ${escapeHtml(input.name)}` : ""}, the refund for order ${escapeHtml(reference)} is complete.</p>`,
        `<p>The money is back with your payment provider. Anything else we can help with?</p>`,
      ].join(""),
    }
    const itemsHtml = Array.isArray(input.items) && input.items.length ? orderItemsTable(input.items) : ""
    const content = bodyByStatus[input.status] + itemsHtml
    const subject = meta.subject.replace("{{ref}}", reference)
    await sendBrandedEmail({
      to: input.email,
      subject,
      title: meta.title,
      badge: meta.badge,
      preheader: meta.title,
      bodyHtml: content,
      eventType: meta.event,
      vars: {
        name: input.name || "",
        reference,
        title: meta.title,
        content,
        items_html: itemsHtml,
        upsell_html: "",
        cta_label: meta.ctaLabel,
        cta_url: trackUrl,
        footer_note: "TechPivo Market order update.",
        tracking_number: input.trackNumber || "",
        tracking_url: input.trackingUrl || trackUrl,
        total: money(input.totalUsd, "$"),
        year: String(new Date().getFullYear()),
        unsubscribe_url: `${SITE}/unsubscribe?email=${encodeURIComponent(input.email)}`,
        preheader: meta.title,
      },
      cta: { label: meta.ctaLabel, url: trackUrl },
      footerNote: "TechPivo Market order update.",
      logoUrl: MARKET_LOGO_URL,
    })
  } catch {
    // never break the status sync
  }
}

/**
 * Abandoned-cart nudge: shows what the shopper left behind + a margin-safe
 * comeback offer (the caller computes the % so it can never eat profit).
 */
export async function notifyAbandonedCart(input: {
  email: string
  name?: string | null
  items?: NotifyLine[]
  subtotalUsd?: number | string | null
  couponCode?: string | null
  offerPct?: number
  reference?: string | null
}): Promise<void> {
  try {
    const itemsHtml = orderItemsTable(input.items || [])
    const upsellHtml = upsellGrid(await fetchUpsells((input.items || []).map((i) => String(i.id || "")).filter(Boolean)))
    const cartUrl = `${SITE}/marketplace/cart`
    const pct = Math.max(0, Math.min(90, Number(input.offerPct) || 0))
    const offerHtml = input.couponCode && pct > 0
      ? `
      <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:18px 0;border-radius:14px;overflow:hidden;background:linear-gradient(120deg,#FFF7ED 0%,#FFEDD5 100%);border:1px solid #FDBA74;">
        <tr><td style="padding:18px 20px;">
          <p style="margin:0 0 4px;font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#C2410C;">Comeback offer — 72 hours only</p>
          <p style="margin:0 0 10px;font-size:15px;color:#7C2D12;line-height:1.5;">Take <strong>${pct}% off</strong> the items you left behind with this one-time code:</p>
          <p style="margin:0;"><span style="display:inline-block;background:#FFFFFF;border:2px dashed #FB923C;border-radius:10px;padding:10px 22px;font-size:18px;font-weight:800;letter-spacing:2px;color:#C2410C;">${escapeHtml(String(input.couponCode))}</span></p>
          <p style="margin:10px 0 0;font-size:12px;color:#9A3412;">Apply it at checkout — valid once, for this cart, expires in 72 hours.</p>
        </td></tr>
      </table>`
      : ""
    const content = [
      `<p>Hi${input.name ? ` ${escapeHtml(String(input.name))}` : ""}, you left a few great picks in your TechPivo Market cart. They're still waiting for you:</p>`,
      itemsHtml,
      input.subtotalUsd != null ? `<p>Cart subtotal: <strong style="color:#FF6B00;">${money(input.subtotalUsd, "$")}</strong></p>` : "",
      offerHtml,
    ].join("")
    await sendBrandedEmail({
      to: input.email,
      subject: input.couponCode && pct > 0
        ? `You left something behind — here's ${pct}% off — TechPivo Market`
        : "You left something behind — TechPivo Market",
      title: "Your cart is waiting",
      badge: "Still thinking?",
      preheader: "Your TechPivo Market picks are still in your cart.",
      bodyHtml: content,
      extraHtml: upsellHtml,
      cta: { label: "Return to your cart", url: cartUrl },
      footerNote: "We only send these reminders occasionally. Your cart is saved for you.",
      logoUrl: MARKET_LOGO_URL,
      eventType: "abandoned_cart",
      vars: {
        name: input.name || "",
        reference: input.reference || "",
        title: "Your cart is waiting",
        content,
        items_html: itemsHtml,
        upsell_html: upsellHtml,
        cta_label: "Return to your cart",
        cta_url: cartUrl,
        footer_note: "We only send these reminders occasionally. Your cart is saved for you.",
        preheader: "Your TechPivo Market picks are still in your cart.",
        code: input.couponCode || "",
        offer_pct: String(pct),
      },
    })
  } catch {
    // never break the sweep
  }
}
