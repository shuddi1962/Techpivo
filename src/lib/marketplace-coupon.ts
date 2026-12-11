"use client"

// Shared cart coupon state (client): one code applied anywhere - cart page,
// checkout modal, checkout page - persists across all of them and survives
// reloads. Validation is a live preview only; the SERVER re-validates and
// deducts before charging, so nothing here can grant a discount.

export interface AppliedCoupon {
  code: string
  discountUsd: number
}

const KEY = "tpm_coupon_v1"

export function readStoredCoupon(): AppliedCoupon | null {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null
    if (!raw) return null
    const v = JSON.parse(raw) as { code?: unknown; discountUsd?: unknown }
    const code = String(v?.code || "").trim().toUpperCase().slice(0, 24)
    const discountUsd = Number(v?.discountUsd) || 0
    if (!code || !(discountUsd >= 0)) return null
    return { code, discountUsd }
  } catch {
    return null
  }
}

export function storeCoupon(c: AppliedCoupon | null): void {
  try {
    if (typeof localStorage === "undefined") return
    if (!c) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(c))
  } catch {
    // ignore
  }
}

/** Live preview check against the server's coupon store. */
export async function validateCouponCode(
  code: string,
  subtotal: number
): Promise<{ ok: boolean; code: string; discountUsd: number; message: string }> {
  const clean = code.trim().toUpperCase().slice(0, 24)
  if (!clean) return { ok: false, code: clean, discountUsd: 0, message: "Enter a code first." }
  try {
    const res = await fetch("/api/marketplace/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: clean, subtotal }),
    })
    const data = await res.json().catch(() => null)
    if (data?.ok) {
      return {
        ok: true,
        code: String(data.code || clean),
        discountUsd: Math.max(0, Math.min(Number(data.discount_usd) || 0, subtotal)),
        message: "Coupon applied.",
      }
    }
    return { ok: false, code: clean, discountUsd: 0, message: String(data?.message || "That code is not valid.") }
  } catch {
    return { ok: false, code: clean, discountUsd: 0, message: "Could not check that code." }
  }
}
