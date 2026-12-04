"use client"

import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import { MARKETPLACE_DOMAIN } from "@/lib/constants"

function subscribe() {
  return () => {}
}

/**
 * True when the browser is on the marketplace subdomain (shop.techpivo.com).
 *
 * The middleware REWRITES shop.techpivo.com/<path> -> /marketplace/<path>
 * server-side, so `usePathname()` still reports the un-prefixed browser path
 * (e.g. "/" or "/cart"). A pathname-only gate therefore lets main-site
 * chrome/overlays leak onto the storefront. The hostname is read through
 * useSyncExternalStore so SSR and hydration agree (server snapshot = false)
 * and the check self-corrects on the client without a hydration mismatch.
 */
export function useIsMarketplaceHost(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => {
      const host = window.location.hostname
      return (
        host === MARKETPLACE_DOMAIN || host.endsWith(`.${MARKETPLACE_DOMAIN}`)
      )
    },
    () => false
  )
}

/**
 * True when the current route belongs to the TechPivo Market storefront -
 * either the shop subdomain (any path) or a /marketplace* path on any host.
 */
export function useIsStorefront(): boolean {
  const isMarketHost = useIsMarketplaceHost()
  const pathname = usePathname()
  const isMarketPath =
    pathname === "/marketplace" || (pathname?.startsWith("/marketplace/") ?? false)
  return isMarketHost || isMarketPath
}

/**
 * Hides main-site overlays/trackers inside the TechPivo Market storefront.
 * The market is a standalone store (own header/footer, own analytics), so
 * main-site widgets - popup ads, cookie banner, CMP, page-view tracker -
 * must never mount, fetch, or pop over the storefront.
 */
export function HideOnStorefront({ children }: { children: React.ReactNode }) {
  if (useIsStorefront()) return null
  return <>{children}</>
}
