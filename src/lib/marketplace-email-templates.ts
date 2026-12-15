import { createClient } from "@/lib/supabase/admin"
import { MARKET_LOGO_URL } from "@/lib/email"

/**
 * Built-in marketplace email templates (Admin > Marketplace > Email).
 *
 * All 20 notification types ship with a modern light-theme HTML body that
 * uses the marketplace favicon logo, a status badge, a CTA, an ORDER ITEMS
 * slot ({{items_html}}) and a product-UPSELL slot ({{upsell_html}}). Senders
 * fill the {{vars}} - admins can edit any template freely; the installer
 * NEVER overwrites a template that already exists for an event.
 */

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://techpivo.com"
const LOGO_URL = MARKET_LOGO_URL

export interface BuiltinEmailEvent {
  eventType: string
  label: string
  subject: string
  badge: string
  ctaLabel: string
  /** Which extra blocks the senders provide for this event. */
  blocks: { items?: boolean; upsell?: boolean }
}

export const BUILTIN_EMAIL_EVENTS: BuiltinEmailEvent[] = [
  {
    eventType: "order_placed",
    label: "Order Placed",
    subject: "We received your order {{reference}} — TechPivo Market",
    badge: "Order received",
    ctaLabel: "View your order",
    blocks: { items: true, upsell: true },
  },
  {
    eventType: "payment_successful",
    label: "Payment Successful",
    subject: "Payment received for order {{reference}} — TechPivo Market",
    badge: "Payment confirmed",
    ctaLabel: "Track your order",
    blocks: { items: true, upsell: true },
  },
  {
    eventType: "payment_failed",
    label: "Payment Failed",
    subject: "Payment problem with order {{reference}} — TechPivo Market",
    badge: "Action needed",
    ctaLabel: "Complete your payment",
    blocks: { items: true },
  },
  {
    eventType: "order_processing",
    label: "Order Processing",
    subject: "Your order {{reference}} is being prepared — TechPivo Market",
    badge: "Preparing your order",
    ctaLabel: "Track your order",
    blocks: { items: true, upsell: true },
  },
  {
    eventType: "order_shipped",
    label: "Order Shipped",
    subject: "Your order {{reference}} has shipped — TechPivo Market",
    badge: "On the way",
    ctaLabel: "Track your order",
    blocks: { items: true, upsell: true },
  },
  {
    eventType: "tracking_available",
    label: "Tracking Available",
    subject: "Tracking is live for order {{reference}} — TechPivo Market",
    badge: "Tracking live",
    ctaLabel: "Track your parcel",
    blocks: { upsell: true },
  },
  {
    eventType: "in_transit",
    label: "In Transit",
    subject: "Order {{reference}} is on the move — TechPivo Market",
    badge: "In transit",
    ctaLabel: "Follow your parcel",
    blocks: { upsell: true },
  },
  {
    eventType: "out_for_delivery",
    label: "Out For Delivery",
    subject: "Order {{reference}} is out for delivery — TechPivo Market",
    badge: "Out for delivery",
    ctaLabel: "Track your parcel",
    blocks: { upsell: true },
  },
  {
    eventType: "delivered",
    label: "Delivered",
    subject: "Order {{reference}} delivered — enjoy! — TechPivo Market",
    badge: "Delivered",
    ctaLabel: "Rate your order",
    blocks: { items: true, upsell: true },
  },
  {
    eventType: "delivery_exception",
    label: "Delivery Exception",
    subject: "Delivery update needed for order {{reference}} — TechPivo Market",
    badge: "Delivery issue",
    ctaLabel: "Get help",
    blocks: {},
  },
  {
    eventType: "order_cancelled",
    label: "Order Cancelled",
    subject: "Order {{reference}} cancelled — TechPivo Market",
    badge: "Order cancelled",
    ctaLabel: "Continue shopping",
    blocks: { upsell: true },
  },
  {
    eventType: "refund_initiated",
    label: "Refund Initiated",
    subject: "Your refund for order {{reference}} has started — TechPivo Market",
    badge: "Refund started",
    ctaLabel: "View order",
    blocks: {},
  },
  {
    eventType: "refund_completed",
    label: "Refund Completed",
    subject: "Refund completed for order {{reference}} — TechPivo Market",
    badge: "Refund complete",
    ctaLabel: "Continue shopping",
    blocks: { upsell: true },
  },
  {
    eventType: "abandoned_cart",
    label: "Abandoned Cart",
    subject: "You left something behind — TechPivo Market",
    badge: "Still thinking?",
    ctaLabel: "Return to your cart",
    blocks: { upsell: true },
  },
  {
    eventType: "back_in_stock",
    label: "Back In Stock",
    subject: "Good news — it's back in stock — TechPivo Market",
    badge: "Back in stock",
    ctaLabel: "Shop it now",
    blocks: { items: true, upsell: true },
  },
  {
    eventType: "seller_order_notification",
    label: "Seller Order Notification",
    subject: "New paid order {{reference}} on TechPivo Market",
    badge: "New order",
    ctaLabel: "Open orders",
    blocks: { items: true },
  },
  {
    eventType: "welcome",
    label: "Welcome",
    subject: "Welcome to TechPivo Market, {{name}}!",
    badge: "Welcome",
    ctaLabel: "Start shopping",
    blocks: { upsell: true },
  },
  {
    eventType: "email_verification",
    label: "Email Verification",
    subject: "Confirm your email — TechPivo Market",
    badge: "Verify email",
    ctaLabel: "Confirm my email",
    blocks: {},
  },
  {
    eventType: "password_reset",
    label: "Password Reset",
    subject: "Reset your TechPivo Market password",
    badge: "Account security",
    ctaLabel: "Choose a new password",
    blocks: {},
  },
  {
    eventType: "promotional",
    label: "Promotional",
    subject: "Fresh deals picked for you — TechPivo Market",
    badge: "Deals for you",
    ctaLabel: "Shop the deals",
    blocks: { upsell: true },
  },
  {
    eventType: "support_request",
    label: "Support Request",
    subject: "Support request from {{name}} — TechPivo Market",
    badge: "Support",
    ctaLabel: "Reply to the customer",
    blocks: {},
  },
  {
    eventType: "dispute_opened",
    label: "Dispute Opened",
    subject: "Dispute opened{{reference}} — TechPivo Market",
    badge: "Dispute",
    ctaLabel: "Open orders",
    blocks: { items: true },
  },
  {
    eventType: "support_reply",
    label: "Support Reply",
    subject: "We received your message — TechPivo Market",
    badge: "Support",
    ctaLabel: "Visit the Help Center",
    blocks: {},
  },
]

/** Full HTML document with {{vars}} placeholders for one event. */
export function buildBuiltinTemplateHtml(ev: BuiltinEmailEvent): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${ev.label}</title></head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">{{preheader}}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#F1F5F9;">
    <tr><td align="center" style="padding:36px 16px;">
      <table width="600" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;width:100%;background:#FFFFFF;border-radius:18px;border:1px solid #E2E8F0;overflow:hidden;">

        <tr>
          <td style="padding:22px 28px;border-bottom:1px solid #EEF2F7;background:linear-gradient(180deg,#FFFFFF 0%,#FBFCFE 100%);">
            <table cellpadding="0" cellspacing="0" role="presentation" width="100%">
              <tr>
                <td valign="middle" style="padding-right:12px;">
                  <img src="${LOGO_URL}" alt="TechPivo Market" width="46" height="46" style="display:block;width:46px;height:46px;border-radius:12px;" />
                </td>
                <td valign="middle">
                  <h1 style="margin:0;font-size:20px;font-weight:800;letter-spacing:-0.4px;color:#0A1628;">TechPivo Market</h1>
                  <p style="margin:2px 0 0;font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#94A3B8;">Tech, decoded. Fast.</p>
                </td>
                <td align="right" valign="middle">
                  <a href="${SITE}/marketplace" style="font-size:12px;font-weight:700;color:#FF6B00;text-decoration:none;white-space:nowrap;">Shop &rarr;</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <tr>
          <td style="padding:24px 28px 0;">
            <span style="display:inline-block;background:#FFF1E6;color:#FF6B00;font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;border-radius:999px;padding:6px 14px;">${ev.badge}</span>
          </td>
        </tr>

        <tr>
          <td style="padding:14px 28px 28px;">
            <h2 style="margin:0 0 14px;font-size:22px;line-height:1.3;font-weight:800;color:#0A1628;">{{title}}</h2>
            <div style="font-size:14.5px;line-height:1.7;color:#334155;">{{content}}</div>

            <table cellpadding="0" cellspacing="0" role="presentation" style="margin:26px 0 0;width:100%;">
              <tr>
                <td align="center" style="background:#FF6B00;border-radius:12px;padding:15px 28px;">
                  <a href="{{cta_url}}" style="color:#FFFFFF;font-size:15px;font-weight:700;text-decoration:none;letter-spacing:0.2px;display:block;">{{cta_label}} &rarr;</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        ${ev.blocks.items ? `
        <tr>
          <td style="padding:0 28px 20px;">
            {{items_html}}
          </td>
        </tr>` : ""}

        ${ev.blocks.upsell ? `
        <tr>
          <td style="padding:0 28px 28px;">
            {{upsell_html}}
          </td>
        </tr>` : ""}

        <tr>
          <td style="padding:20px 28px 26px;border-top:1px solid #EEF2F7;background:#F8FAFC;border-radius:0 0 18px 18px;">
            <p style="margin:0 0 10px;font-size:12.5px;">
              <a href="${SITE}/marketplace/track" style="color:#FF6B00;text-decoration:none;font-weight:700;">Track an order</a>
              <span style="color:#CBD5E1;">&nbsp;&middot;&nbsp;</span>
              <a href="${SITE}/marketplace" style="color:#FF6B00;text-decoration:none;font-weight:700;">Shop</a>
              <span style="color:#CBD5E1;">&nbsp;&middot;&nbsp;</span>
              <a href="${SITE}/contact" style="color:#FF6B00;text-decoration:none;font-weight:700;">Help</a>
            </p>
            <p style="margin:0 0 6px;font-size:12px;color:#64748B;line-height:1.6;">{{footer_note}}</p>
            <p style="margin:0 0 6px;font-size:12px;color:#94A3B8;">Prefer fewer emails? <a href="{{unsubscribe_url}}" style="color:#64748B;text-decoration:underline;">Unsubscribe</a></p>
            <p style="margin:8px 0 0;font-size:11px;color:#94A3B8;">&copy; {{year}} TechPivo Market &middot; <a href="${SITE}/marketplace" style="color:#64748B;text-decoration:none;">techpivo.com/marketplace</a></p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`
}

/**
 * Install any missing built-in templates. Rows that already exist for an
 * event (admin-edited or previously installed) are NEVER touched. Returns
 * how many were installed.
 */
export async function ensureBuiltinEmailTemplates(): Promise<number> {
  const admin = createClient()
  let installed = 0
  for (const ev of BUILTIN_EMAIL_EVENTS) {
    try {
      const { data: existing } = await admin
        .from("marketplace_email_templates")
        .select("id")
        .eq("event_type", ev.eventType)
        .limit(1)
      if (existing && existing.length > 0) continue
      const { error } = await admin.from("marketplace_email_templates").insert({
        name: `Built-in — ${ev.label}`,
        event_type: ev.eventType,
        subject: ev.subject,
        html_content: buildBuiltinTemplateHtml(ev),
        is_active: true,
      })
      if (!error) installed++
    } catch {
      // never block the caller - template install is best-effort
    }
  }
  return installed
}
