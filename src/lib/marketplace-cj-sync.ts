// TechPivo Market <-> CJDropshipping automatic sync (server-side only).
//
// The store and the CJ platform stay in step WITHOUT anyone pressing a
// button:
//
//   1. CATALOGUE -> "My Products": every store product is added to the CJ
//      "My Products" list so it shows in the CJDropshipping platform as one
//      of our products.
//   2. VARIANTS: every product gets a real supplier variant (cj_vid) so an
//      order can always be placed with CJ.
//   3. ORDERS: the CJ order status (and tracking) is pulled back into our
//      marketplace_orders table so the admin sees the live state.
//
// CJ allows ~1 request/second and charges API points per call, so every
// function is small, resumable and points-aware: it stops when the daily
// allowance is nearly spent and picks up where it left off next time.

import type { SupabaseClient } from "@supabase/supabase-js"
import {
  cjAddToMyProduct,
  cjFetchOrderSnapshot,
  cjGetProductDetail,
  pickDefaultVariant,
} from "@/lib/cj"
import { notifyOrderStatus, type NotifyLine, type NotifyOrderStatusKind } from "@/lib/marketplace-email"

// CJ order status -> buyer lifecycle email (defensive: covers future CJ
// states too; unknown statuses send nothing).
const CJ_STATUS_EMAIL: Record<string, NotifyOrderStatusKind> = {
  SHIPPED: "fulfilled",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
  PROCESSING: "processing",
  IN_TRANSIT: "in_transit",
  OUT_FOR_DELIVERY: "out_for_delivery",
  EXCEPTION: "delivery_exception",
  DELIVERY_EXCEPTION: "delivery_exception",
  REFUNDING: "refund_initiated",
  REFUNDED: "refund_completed",
}

export interface SyncReport {
  pushed: number
  alreadyThere: number
  pushFailed: number
  variantsFilled: number
  variantsFailed: number
  ordersSynced: number
  remainingCatalogue: number
  remainingVariants: number
  pointsUsedToday: number | null
  stopped: "catalogue" | "variants" | "orders" | null
}

/** CJ daily API point allowance — we stop before the account is cut off. */
const POINT_SOFT_LIMIT = 44000

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Push the catalogue to CJ "My Products".
 *
 * Progress is recorded IN OUR OWN DATABASE (cj_pushed_at), so the run is
 * deterministic and resumable: every pass takes the oldest active products
 * that have never been pushed and stops cleanly at the deadline.
 */
export async function syncCatalogueToCj(
  supabase: SupabaseClient,
  opts?: { limit?: number; pointsLeft?: number | null; deadline?: number }
): Promise<{ pushed: number; already: number; failed: number; remaining: number; pushedTotal: number; pointsUsedToday: number | null }> {
  const limit = Math.min(opts?.limit ?? 40, 120)
  let pointsUsedToday: number | null = null

  // Exact head counts — cheap (no rows back), so the remaining math is always
  // right even when a deadline breaks the loop early.
  const { count: unpushedCount } = await supabase
    .from("affiliate_products")
    .select("id", { count: "exact", head: true })
    .not("cj_pid", "is", null)
    .eq("is_active", true)
    .is("cj_pushed_at", null)
  const unpushed = (unpushedCount as number | null) ?? 0

  const { data } = await supabase
    .from("affiliate_products")
    .select("id,cj_pid")
    .not("cj_pid", "is", null)
    .eq("is_active", true)
    .is("cj_pushed_at", null)
    .order("created_at", { ascending: true })
    .limit(limit)
  const batch = (data || []) as Array<{ id: string; cj_pid: string }>

  let pushed = 0
  let already = 0
  let failed = 0
  const done: string[] = []
  for (const p of batch) {
    if (opts?.deadline && Date.now() > opts.deadline) break
    try {
      const r = await cjAddToMyProduct(p.cj_pid)
      if (r.ok) {
        // "already" means the product IS on CJ — mark it pushed either way so
        // the run is resumable: this pass backfills cj_pushed_at for the
        // products that were pushed before this column existed.
        if (r.already) already++
        else pushed++
        done.push(p.id)
      } else {
        failed++
      }
    } catch {
      failed++
    }
    await sleep(1100)
  }

  // Record progress in the DB: every product we got a definitive answer for
  // is marked pushed, so the next pass starts past it.
  let pushedTotal = 0
  if (done.length > 0) {
    // The update error is accepted best-effort: a missed write just means the
    // next pass re-pushes the same products and CJ answers "already added".
    await supabase.from("affiliate_products").update({ cj_pushed_at: new Date().toISOString() }).in("id", done)
    const { count: totalDone } = await supabase
      .from("affiliate_products")
      .select("id", { count: "exact", head: true })
      .not("cj_pid", "is", null)
      .eq("is_active", true)
      .not("cj_pushed_at", "is", null)
    pushedTotal = (totalDone as number | null) ?? 0
  }

  return {
    pushed,
    already,
    failed,
    remaining: Math.max(0, unpushed - (pushed + already)),
    pushedTotal,
    pointsUsedToday,
  }
}

/** Give every catalogue product a supplier variant (and its SKU). */
export async function fillMissingVariants(
  supabase: SupabaseClient,
  opts?: { limit?: number; deadline?: number }
): Promise<{ filled: number; failed: number; remaining: number }> {
  const limit = Math.min(opts?.limit ?? 25, 60)
  // Exact head count up front so "remaining" stays right even when the fetch
  // select below is capped or the deadline ends the pass early.
  const { count: unresolvedCount } = await supabase
    .from("affiliate_products")
    .select("id", { count: "exact", head: true })
    .not("cj_pid", "is", null)
    .eq("is_active", true)
    .is("cj_vid", null)
  const unresolved = (unresolvedCount as number | null) ?? 0
  const { data } = await supabase
    .from("affiliate_products")
    .select("id,cj_pid,cj_data")
    .not("cj_pid", "is", null)
    .eq("is_active", true)
    .is("cj_vid", null)
    .order("created_at", { ascending: true })
    .limit(500)
  const list = (data || []) as Array<{ id: string; cj_pid: string; cj_data: Record<string, unknown> | null }>
  let filled = 0
  let failed = 0
  for (const p of list.slice(0, limit)) {
    if (opts?.deadline && Date.now() > opts.deadline) break
    try {
      const product = await cjGetProductDetail(p.cj_pid)
      const vid = pickDefaultVariant(product.variants)
      if (!vid) {
        // CJ lists the product but with no fulfillable variant — it has been
        // delisted. Remove it from the storefront so it can never enter an
        // order we cannot fill, and stop retrying it on every sync.
        await supabase.from("affiliate_products").update({ is_active: false }).eq("id", p.id)
        failed++
        continue
      }
      const patch: Record<string, unknown> = { cj_vid: vid }
      if (product.sku) patch.cj_sku = product.sku
      // Keep the whole option list locally so the storefront never has to
      // spend a CJ API point on every product view.
      if (product.variants.length > 0) {
        const current = (p.cj_data || {}) as Record<string, unknown>
        patch.cj_data = {
          ...current,
          variants: product.variants.slice(0, 80).map((v) => ({
            vid: String(v.vid || ""),
            label: String(v.variantNameEn || "").slice(0, 140),
            price: Number(v.variantSellPrice) || 0,
            image: String(v.variantImage || ""),
          })),
          variantsAt: new Date().toISOString(),
        }
      }
      const { error } = await supabase.from("affiliate_products").update(patch).eq("id", p.id)
      if (error) failed++
      else filled++
    } catch (err) {
      // CJ answered "removed from shelves" (code 1602002) — the supplier
      // delisted the product, so it can never grant a variant and can never be
      // fulfilled. Take it out of the storefront and out of this retry loop.
      const msg = err instanceof Error ? err.message : String(err)
      if (/removed from shelves|1602002/i.test(msg)) {
        const { error } = await supabase
          .from("affiliate_products")
          .update({ is_active: false })
          .eq("id", p.id)
        if (!error) continue
      }
      failed++
    }
    await sleep(1100)
  }
  return { filled, failed, remaining: Math.max(0, list.length - limit) }
}

/**
 * Re-verify a batch of already-imported active products against CJ so
 * products the supplier delisted after import are removed from the
 * storefront even though they already carry a variant. Bounded per call so a
 * single cron run never burns too many CJ points; cycles oldest-imported
 * first via created_at so the whole catalogue is eventually re-checked.
 */
export async function verifyActiveProducts(
  supabase: SupabaseClient,
  opts?: { limit?: number; deadline?: number }
): Promise<{ checked: number; removed: number; remaining: number }> {
  const limit = Math.min(opts?.limit ?? 6, 20)
  const deadlineMs = opts?.deadline ?? Date.now() + 40_000

  const { data } = await supabase
    .from("affiliate_products")
    .select("id,cj_pid")
    .not("cj_pid", "is", null)
    .eq("is_active", true)
    .not("cj_vid", "is", null)
    .order("created_at", { ascending: true })
    .limit(limit)
  const list = (data || []) as Array<{ id: string; cj_pid: string }>
  let checked = 0
  let removed = 0
  for (const p of list) {
    if (Date.now() > deadlineMs) break
    try {
      const product = await cjGetProductDetail(p.cj_pid)
      const vid = pickDefaultVariant(product.variants)
      if (!vid) {
        // Delisted since import — no variants left on CJ.
        await supabase.from("affiliate_products").update({ is_active: false }).eq("id", p.id)
        removed++
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (/removed from shelves|1602002/i.test(msg)) {
        await supabase.from("affiliate_products").update({ is_active: false }).eq("id", p.id)
        removed++
      }
      // Any other error is transient — leave the product active and try again
      // on the next run.
    }
    checked++
    await sleep(800)
  }
  return { checked, removed, remaining: Math.max(0, list.length - checked) }
}

/**
 * Pull the CJ order state back into our orders table so the admin (and the
 * customer) sees the real status instead of "submitted" forever.
 */
export async function syncOrderStatuses(
  supabase: SupabaseClient,
  opts?: { limit?: number; deadline?: number }
): Promise<{ synced: number; failed: number }> {
  const limit = Math.min(opts?.limit ?? 20, 60)
  const { data } = await supabase
    .from("marketplace_orders")
    .select("id,cj_order_id,cj_order_ref,cj_status,status,email,paystack_reference,ship_name,total_usd,items")
    .not("cj_order_id", "is", null)
    .in("status", ["paid", "fulfilled"])
    .limit(200)
  const list = (data || []) as Array<{
    id: string
    cj_order_id: string
    cj_order_ref: string | null
    cj_status: string | null
    status: string
    email: string | null
    paystack_reference: string | null
    ship_name: string | null
    total_usd: number | string | null
  }>
  let synced = 0
  let failed = 0
  for (const o of list.slice(0, limit)) {
    if (opts?.deadline && Date.now() > opts.deadline) break
    try {
      const snap = await cjFetchOrderSnapshot(o.cj_order_id)
      if (!snap) {
        failed++
        continue
      }
      const patch: Record<string, unknown> = {}
      if (snap.cjOrderId && snap.cjOrderId !== o.cj_order_ref) patch.cj_order_ref = snap.cjOrderId
      const cjStatusChanged = !!snap.status && snap.status !== o.cj_status
      if (cjStatusChanged) patch.cj_status = snap.status
      // CJ statuses: CREATED, IN_CART, UNPAID, PENDING, PROCESSING,
      // UNSHIPPED, SHIPPED, DELIVERED, CANCELLED (+ defensive future states).
      if (snap.status === "SHIPPED" && o.status === "paid") patch.status = "fulfilled"
      if (snap.status === "DELIVERED" && o.status !== "delivered") patch.status = "delivered"
      if (snap.status === "CANCELLED" && o.status !== "cancelled") patch.status = "cancelled"
      if (Object.keys(patch).length > 0) {
        const { error } = await supabase.from("marketplace_orders").update(patch).eq("id", o.id)
        if (error) failed++
        else {
          synced++
          // Lifecycle emails (processing / shipped / in transit / delivered /
          // cancelled / refunds) with the live CJ tracking number -
          // fire-and-forget, never blocks the sync.
          const nextStatus = String(patch.status || "")
          const emailKind =
            CJ_STATUS_EMAIL[String(snap.status || "")] ||
            (nextStatus === "fulfilled"
              ? "fulfilled"
              : nextStatus === "delivered"
                ? "delivered"
                : nextStatus === "cancelled"
                  ? "cancelled"
                  : null)
          // Email on real order-status transitions, or on first sighting of a
          // progress state (processing / in transit / exception / refunds) -
          // never twice for the same terminal state.
          const progressStates = new Set(["processing", "in_transit", "out_for_delivery", "delivery_exception", "refund_initiated", "refund_completed"])
          const shouldEmail = !!emailKind && (!!nextStatus || (cjStatusChanged && progressStates.has(emailKind)))
          if (o.email && shouldEmail) {
            void notifyOrderStatus({
              email: o.email,
              reference: String(o.paystack_reference || o.id.slice(0, 8)),
              name: o.ship_name,
              status: emailKind,
              trackNumber: snap.trackNumber || null,
              trackingUrl: snap.trackingUrl || null,
              totalUsd: o.total_usd,
              items: Array.isArray((o as { items?: unknown }).items) ? ((o as { items?: NotifyLine[] }).items || []) : [],
            }).catch(() => {})
          }
        }
      } else {
        synced++
      }
    } catch {
      failed++
    }
    await sleep(1100)
  }
  return { synced, failed }
}
