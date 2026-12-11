"use client"

// Shared coupon / promo code box - cart page, checkout modal, checkout page.
// Applying stores the code so every payment surface (and the gateway charge)
// carries the same discount; removing clears it everywhere.

import { useState } from "react"
import { validateCouponCode, type AppliedCoupon } from "@/lib/marketplace-coupon"

export function CouponBox({
  subtotal,
  coupon,
  onChange,
}: {
  subtotal: number
  coupon: AppliedCoupon | null
  onChange: (c: AppliedCoupon | null) => void
}) {
  const [input, setInput] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")

  const apply = async () => {
    const code = input.trim().toUpperCase()
    if (!code || busy) return
    setBusy(true)
    setMsg("")
    const res = await validateCouponCode(code, subtotal)
    setBusy(false)
    if (res.ok) {
      onChange({ code: res.code, discountUsd: res.discountUsd })
      setMsg(res.message)
    } else {
      onChange(null)
      setMsg(res.message)
    }
  }

  if (coupon) {
    return (
      <div>
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2">
          <span className="min-w-0 truncate text-xs font-bold text-[#047857] font-mono tracking-wide">
            {coupon.code} applied
          </span>
          <button
            type="button"
            onClick={() => {
              onChange(null)
              setInput("")
              setMsg("")
            }}
            className="shrink-0 text-xs font-semibold text-slate-500 hover:text-[#EF4444]"
          >
            Remove
          </button>
        </div>
        {msg && <p className="mt-1 text-xs text-[#047857]">{msg}</p>}
      </div>
    )
  }

  return (
    <div>
      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 24))}
          placeholder="Promo or coupon code"
          aria-label="Promo or coupon code"
          className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono uppercase placeholder:font-sans placeholder:normal-case focus:border-[#F59E0B] focus:outline-none"
        />
        <button
          type="button"
          onClick={apply}
          disabled={busy || !input.trim()}
          className="shrink-0 rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-black disabled:opacity-50"
        >
          {busy ? "Checking..." : "Apply"}
        </button>
      </div>
      {msg && <p className="mt-1 text-xs text-[#EF4444]">{msg}</p>}
    </div>
  )
}
