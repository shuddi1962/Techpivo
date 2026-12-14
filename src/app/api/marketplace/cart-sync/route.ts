import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/admin"
import { createClient as createSessionClient } from "@/lib/supabase/server"
import { isSameOrigin } from "@/lib/csrf"
import { checkRateLimit, clientIp } from "@/lib/rate-limiter"

export const dynamic = "force-dynamic"

// POST /api/marketplace/cart-sync — best-effort persistence of the (client
// side) shopping cart into marketplace_carts so the abandoned-cart monitor
// can nudge shoppers who leave items behind. Email priority: lead email the
// shopper typed at checkout -> signed-in account email -> null (guest carts
// are saved too, but only emailed when an address is known).
const MAX_ITEMS = 50

export async function POST(request: NextRequest) {
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const limit = checkRateLimit(`mkt_cart_sync_${clientIp(request)}`, { limit: 60, windowMs: 60_000 })
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests." }, { status: 429 })
    }
    const body = await request.json().catch(() => null)
    const sessionId = String(body?.session_id || "").trim().slice(0, 80)
    if (!sessionId) return NextResponse.json({ error: "session_id required" }, { status: 400 })

    const rawItems = Array.isArray(body?.items) ? body.items.slice(0, MAX_ITEMS) : []
    const items = rawItems
      .map((it: Record<string, unknown>) => ({
        id: String(it?.id || "").slice(0, 60),
        name: String(it?.name || "").slice(0, 200),
        qty: Math.max(1, Math.min(99, Number(it?.qty) || 1)),
        unit_usd: Math.max(0, Number(it?.unit_usd) || 0),
        image: it?.image ? String(it.image).slice(0, 500) : null,
      }))
      .filter((it: { id: string }) => it.id)

    const admin = createClient()
    // Enrich lines server-side (the client cart store only holds id + qty) so
    // the saved row carries real names/prices for the reminder email.
    const ids = [...new Set(items.map((it: { id: string }) => it.id))]
    if (ids.length) {
      try {
        const { data: prods } = await admin
          .from("affiliate_products")
          .select("id,product_name,sale_price,original_price,product_image_url")
          .in("id", ids)
          .limit(MAX_ITEMS)
        const byId = new Map(
          ((prods || []) as Array<{ id: string; product_name: string | null; sale_price: number | null; original_price: number | null; product_image_url: string | null }>).map((p) => [String(p.id), p])
        )
        for (const it of items as Array<{ id: string; name: string; unit_usd: number; image: string | null }>) {
          const p = byId.get(it.id)
          if (!p) continue
          if (!it.name) it.name = String(p.product_name || "").slice(0, 200)
          if (!it.unit_usd) it.unit_usd = Number(p.sale_price || 0) || 0
          if (!it.image) it.image = p.product_image_url ? String(p.product_image_url).slice(0, 500) : null
        }
      } catch {
        // enrichment is best-effort
      }
    }
    const subtotalUsd = (items as Array<{ qty: number; unit_usd: number }>).reduce(
      (sum, it) => sum + it.qty * it.unit_usd,
      0
    )

    // 1) explicit lead email (typed at checkout), 2) signed-in account.
    let email = String(body?.email || "").trim().toLowerCase().slice(0, 200)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      email = ""
      try {
        const supabase = createSessionClient()
        const { data } = await supabase.auth.getUser()
        email = String(data.user?.email || "").toLowerCase()
      } catch {
        // guest
      }
    }

    if (!items.length) {
      // Empty cart - drop the saved row so we never nudge an empty cart.
      await admin.from("marketplace_carts").delete().eq("session_id", sessionId)
      return NextResponse.json({ ok: true, cleared: true })
    }

    const row = {
      session_id: sessionId,
      email: email || null,
      items: items as unknown as never,
      subtotal_usd: Math.round(subtotalUsd * 100) / 100,
      updated_at: new Date().toISOString(),
    }
    // marketplace_carts has no unique(session_id) - update-or-insert manually.
    const { data: existing } = await admin
      .from("marketplace_carts")
      .select("id")
      .eq("session_id", sessionId)
      .limit(1)
    const { error } =
      existing && existing.length
        ? await admin.from("marketplace_carts").update(row).eq("id", (existing[0] as { id: string }).id)
        : await admin.from("marketplace_carts").insert({ ...row, subtotal_usd: row.subtotal_usd, items: row.items })
    if (error) return NextResponse.json({ ok: false, error: "Cart not saved" }, { status: 200 })
    return NextResponse.json({ ok: true })
  } catch {
    // cart sync must never break shopping
    return NextResponse.json({ ok: false }, { status: 200 })
  }
}
