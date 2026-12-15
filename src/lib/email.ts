import { Resend } from "resend"
import { createClient } from "@/lib/supabase/admin"

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://techpivo.com"
// Marketplace logo = the site favicon PNG (SVG never renders in Gmail/Outlook).
export const BRAND_LOGO_URL = `${SITE}/icon.png`
// Marketplace (shop.techpivo.com) emails use the same favicon PNG so the logo
// renders everywhere; keep a separate export so shop vs main-site emails can
// be differentiated in the future without touching every send site.
export const MARKET_LOGO_URL = `${SITE}/icon.png`
export const BRAND_FROM = "TechPivo Market <newsletter@newsletter.techpivo.com>"

// ---------------------------------------------------------------------------
// Dedicated sender identities per event family (all on the verified sending
// domain, so each template type lands from its own address instead of one
// newsletter@ for everything).
// ---------------------------------------------------------------------------
const SENDERS = {
  orders: "TechPivo Market Orders <orders@newsletter.techpivo.com>",
  tracking: "TechPivo Market Tracking <tracking@newsletter.techpivo.com>",
  accounts: "TechPivo Accounts <accounts@newsletter.techpivo.com>",
  deals: "TechPivo Deals <deals@newsletter.techpivo.com>",
  market: "TechPivo Market <market@newsletter.techpivo.com>",
  support: "TechPivo Support <support@newsletter.techpivo.com>",
} as const

const EVENT_SENDER: Record<string, keyof typeof SENDERS> = {
  order_placed: "orders",
  payment_successful: "orders",
  payment_failed: "orders",
  order_processing: "orders",
  order_cancelled: "orders",
  refund_initiated: "orders",
  refund_completed: "orders",
  seller_order_notification: "market",
  order_shipped: "tracking",
  tracking_available: "tracking",
  in_transit: "tracking",
  out_for_delivery: "tracking",
  delivered: "tracking",
  delivery_exception: "tracking",
  welcome: "accounts",
  email_verification: "accounts",
  password_reset: "accounts",
  promotional: "deals",
  abandoned_cart: "deals",
  back_in_stock: "deals",
  support_request: "support",
  dispute_opened: "support",
  support_reply: "support",
}

/** The verified "from" identity for an event (orders@ / tracking@ / ...). */
export function senderForEvent(eventType?: string): string {
  const family = EVENT_SENDER[String(eventType || "generic")]
  return family ? SENDERS[family] : BRAND_FROM
}

// ---------------------------------------------------------------------------
// Event registry - mirrors Admin > Email Management's EVENT_TYPES exactly.
// ---------------------------------------------------------------------------
export type EmailEventType =
  | "order_placed"
  | "payment_successful"
  | "payment_failed"
  | "order_processing"
  | "order_shipped"
  | "tracking_available"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "delivery_exception"
  | "order_cancelled"
  | "refund_initiated"
  | "refund_completed"
  | "abandoned_cart"
  | "back_in_stock"
  | "seller_order_notification"
  | "welcome"
  | "email_verification"
  | "password_reset"
  | "promotional"
  | "generic"

// Older senders used these keys - map them onto the registry so existing DB
// templates keep matching after the rename.
const EVENT_ALIASES: Record<string, string[]> = {
  order_confirmed: ["payment_successful", "order_placed"],
  order_delivered: ["delivered"],
  admin_new_order: ["seller_order_notification"],
  tracking_update: ["in_transit", "tracking_available"],
}

async function resolveTemplate(eventType?: string): Promise<{ id: string; subject?: string; html: string } | null> {
  const key = String(eventType || "")
  if (!key || key === "generic") return null
  const candidates = [key, ...(EVENT_ALIASES[key] || [])]
  try {
    const supabase = createClient()
    for (const ev of candidates) {
      const { data } = await supabase
        .from("marketplace_email_templates")
        .select("id,subject,html_content")
        .eq("event_type", ev)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle()
      const row = data as { id: string; subject?: string | null; html_content?: string | null } | null
      if (row?.html_content) return { id: row.id, subject: row.subject || undefined, html: row.html_content }
    }
    return null
  } catch {
    return null
  }
}

function fillVars(html: string, vars: Record<string, string>): string {
  return html.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k: string) => (k in vars ? vars[k] : ""))
}

/** Fire-and-forget send log so Admin > Email Management shows every send. */
function logEmail(eventType: string, to: string, status: "sent" | "failed", providerMessageId: string | null, error: string | null, templateId: string | null): void {
  try {
    void createClient()
      .from("marketplace_email_logs")
      .insert({
        template_id: templateId,
        recipient_email: to.slice(0, 200),
        event_type: eventType.slice(0, 60),
        status,
        provider_message_id: providerMessageId,
        error: error ? error.slice(0, 500) : null,
      })
      .then(() => undefined)
  } catch {
    // logging must never break sending
  }
}

export interface BrandedEmailOptions {
  title: string
  preheader?: string
  bodyHtml: string
  cta?: { label: string; url: string }
  footerNote?: string
  unsubscribeUrl?: string
  /** Small status chip shown above the title (e.g. "Order confirmed"). */
  badge?: string
  /** Extra full-width block below the CTA - product grids, upsells, ... */
  extraHtml?: string
  /** Logo image URL shown in the header (defaults to the site favicon PNG).
   *  Pass MARKET_LOGO_URL for shop/marketplace emails or BRAND_LOGO_URL for
   *  main-site TechPivo emails. */
  logoUrl?: string
}

/**
 * Modern light-theme email document - 600px card, marketplace favicon logo,
 * status badge, orange CTA, product/upsell slots, footer with shop links.
 * This is the fallback layout; an active template in
 * marketplace_email_templates overrides subject + html entirely.
 */
export function brandedEmail(opts: BrandedEmailOptions): string {
  const {
    title,
    preheader = "",
    bodyHtml,
    cta,
    footerNote = "You are receiving this because you are part of the TechPivo community.",
    unsubscribeUrl,
    badge,
    extraHtml = "",
    logoUrl = BRAND_LOGO_URL,
  } = opts

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"></head>
<body style="margin:0;padding:0;background:#F3F4F6;font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${preheader}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>` : ""}
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#F3F4F6;">
    <tr><td align="center" style="padding:24px 16px;">
      <table width="600" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;width:100%;background:#FFFFFF;border-radius:16px;border:1px solid #E5E7EB;overflow:hidden;">

        <!-- Brand header -->
        <tr>
          <td style="padding:20px 24px;border-bottom:1px solid #E5E7EB;">
            <table cellpadding="0" cellspacing="0" role="presentation" width="100%">
              <tr>
                <td valign="middle" style="padding-right:12px;">
                  <img src="${logoUrl}" alt="TechPivo Market" width="40" height="40" style="display:block;width:40px;height:40px;border-radius:10px;" />
                </td>
                <td valign="middle">
                  <h1 style="margin:0;font-size:18px;font-weight:700;letter-spacing:-0.4px;color:#111827;">TechPivo Market</h1>
                  <p style="margin:1px 0 0;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#6B7280;">Tech, decoded.</p>
                </td>
                <td align="right" valign="middle">
                  <a href="${SITE}/marketplace" style="font-size:12px;font-weight:700;color:#F59E0B;text-decoration:none;white-space:nowrap;">Shop &rarr;</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Hero -->
        ${badge ? `
        <tr>
          <td style="padding:24px 28px 0;">
            <span style="display:inline-block;background:#FFF1E6;color:#FF6B00;font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;border-radius:999px;padding:6px 14px;">${badge}</span>
          </td>
        </tr>` : ""}

        <!-- Body -->
        <tr>
          <td style="padding:${badge ? "14px" : "28px"} 28px 28px;">
            <h2 style="margin:0 0 14px;font-size:22px;line-height:1.3;font-weight:800;color:#0A1628;">${title}</h2>
            <div style="font-size:14.5px;line-height:1.7;color:#334155;">${bodyHtml}</div>

            ${cta ? `
            <table cellpadding="0" cellspacing="0" role="presentation" style="margin:26px 0 0;width:100%;">
              <tr>
                <td align="center" style="background:#FF6B00;border-radius:12px;padding:15px 28px;">
                  <a href="${cta.url}" style="color:#FFFFFF;font-size:15px;font-weight:700;text-decoration:none;letter-spacing:0.2px;display:block;">${cta.label} &rarr;</a>
                </td>
              </tr>
            </table>` : ""}
          </td>
        </tr>

        ${extraHtml ? `
        <!-- Extra block (products, upsells, ...) -->
        <tr>
          <td style="padding:0 28px 28px;">${extraHtml}</td>
        </tr>` : ""}

        <!-- Footer -->
        <tr>
          <td style="padding:20px 28px 26px;border-top:1px solid #EEF2F7;background:#F8FAFC;border-radius:0 0 18px 18px;">
            <p style="margin:0 0 10px;font-size:12.5px;">
              <a href="${SITE}/marketplace/track" style="color:#FF6B00;text-decoration:none;font-weight:700;">Track an order</a>
              <span style="color:#CBD5E1;">&nbsp;&middot;&nbsp;</span>
              <a href="${SITE}/marketplace" style="color:#FF6B00;text-decoration:none;font-weight:700;">Shop</a>
              <span style="color:#CBD5E1;">&nbsp;&middot;&nbsp;</span>
              <a href="${SITE}/contact" style="color:#FF6B00;text-decoration:none;font-weight:700;">Help</a>
            </p>
            <p style="margin:0 0 6px;font-size:12px;color:#64748B;line-height:1.6;">${footerNote}</p>
            ${unsubscribeUrl ? `<p style="margin:0 0 6px;font-size:12px;color:#94A3B8;">Prefer fewer emails? <a href="${unsubscribeUrl}" style="color:#64748B;text-decoration:underline;">Unsubscribe</a></p>` : ""}
            <p style="margin:8px 0 0;font-size:11px;color:#94A3B8;">&copy; ${new Date().getFullYear()} TechPivo Market &middot; <a href="${SITE}/marketplace" style="color:#64748B;text-decoration:none;">techpivo.com/marketplace</a></p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`
}

export async function sendBrandedEmail(input: {
  to: string
  subject: string
  title: string
  bodyHtml: string
  preheader?: string
  cta?: { label: string; url: string }
  footerNote?: string
  unsubscribeUrl?: string
  badge?: string
  extraHtml?: string
  replyTo?: string
  /** Template event (payment_successful, order_shipped, ...) - an active
   *  custom template for this event replaces the built-in subject + body. */
  eventType?: EmailEventType | string
  /** {{variable}} values for a custom template body (HTML fragments allowed:
   *  {{items_html}}, {{upsell_html}}, {{content}}, ...). */
  vars?: Record<string, string>
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    logEmail(input.eventType || "generic", input.to, "failed", null, "RESEND_API_KEY not configured", null)
    return { ok: false, error: "RESEND_API_KEY not configured" }
  }

  // Custom template override (designed + activated in Admin > Email Mgmt).
  let subject = input.subject
  let html = brandedEmail(input)
  let templateId: string | null = null
  // Default {{vars}} so an active template can never render an empty body -
  // explicit input.vars win over these.
  const vars: Record<string, string> = {
    title: input.title,
    content: input.bodyHtml,
    preheader: input.preheader || "",
    cta_label: input.cta?.label || "",
    cta_url: input.cta?.url || `${SITE}/marketplace`,
    footer_note: input.footerNote || "You are receiving this because you are part of the TechPivo Market community.",
    unsubscribe_url: input.unsubscribeUrl || `${SITE}/unsubscribe?email=${encodeURIComponent(input.to)}`,
    year: String(new Date().getFullYear()),
    ...(input.vars || {}),
  }
  const tpl = await resolveTemplate(input.eventType)
  if (tpl) {
    templateId = tpl.id
    if (tpl.subject) subject = fillVars(tpl.subject, vars)
    html = fillVars(tpl.html, vars)
  }

  const resend = new Resend(apiKey)
  const { data, error } = await resend.emails.send({
    from: senderForEvent(input.eventType),
    to: input.to,
    subject,
    replyTo: input.replyTo,
    html,
    text: subject, // plain-text fallback improves deliverability
    headers: {
      // One-click unsubscribe (RFC 8058) - inbox providers reward this and
      // it stops "appears suspicious" flags on bulk-similar mail.
      "List-Unsubscribe": `<${SITE}/unsubscribe?email=${encodeURIComponent(input.to)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  })

  if (error) {
    logEmail(input.eventType || "generic", input.to, "failed", null, error.message, templateId)
    return { ok: false, error: error.message }
  }
  logEmail(input.eventType || "generic", input.to, "sent", data?.id || null, null, templateId)
  return { ok: true, id: data?.id }
}
