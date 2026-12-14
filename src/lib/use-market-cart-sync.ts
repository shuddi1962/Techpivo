"use client"

import { useEffect } from "react"
import { useMarketCart } from "@/lib/marketplace-cart"

/**
 * Best-effort cart persistence for the abandoned-cart monitor: debounced
 * POST of the current cart (id + qty only - the API enriches names/prices)
 * into marketplace_carts, keyed by a per-tab session id. The lead email the
 * shopper types at checkout is picked up from localStorage; signed-in
 * members are matched by their account email server-side.
 */
export function useMarketCartSync(): void {
  const lines = useMarketCart()
  useEffect(() => {
    if (typeof window === "undefined") return
    const t = setTimeout(() => {
      try {
        let sid = sessionStorage.getItem("tp_market_cart_session")
        if (!sid) {
          sid = `cs-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
          sessionStorage.setItem("tp_market_cart_session", sid)
        }
        void fetch("/api/marketplace/cart-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            session_id: sid,
            email: localStorage.getItem("tp_market_lead_email") || "",
            items: lines.map((l) => ({ id: l.id, qty: l.qty })),
          }),
          keepalive: true,
        }).catch(() => {})
      } catch {
        // cart sync must never break shopping
      }
    }, 4000)
    return () => clearTimeout(t)
  }, [lines])
}
