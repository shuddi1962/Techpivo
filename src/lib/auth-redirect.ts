import { MARKETPLACE_DOMAIN } from "@/lib/constants"

/** True when the given hostname (optionally with :port) is the marketplace
 *  subdomain (shop.techpivo.com) or one of its children. */
export function isMarketplaceHostname(host: string): boolean {
  const h = (host || "").toLowerCase().split(":")[0]
  return h === MARKETPLACE_DOMAIN || h.endsWith(`.${MARKETPLACE_DOMAIN}`)
}

/**
 * Post-login destination.
 *
 * A login performed on shop.techpivo.com (the TechPivo Market storefront)
 * must land on the shop's OWN dashboard - `/marketplace/account` ("Your
 * Market Dashboard") - while a login on the main site lands on the main
 * account area (`/account/activity`). The credentials and session are the
 * same either way (auth cookies are scoped to `.techpivo.com`), only the
 * destination differs per host.
 *
 * Pass `host` explicitly in server code (route handlers/middleware); when
 * omitted it is read from `window.location.hostname` in the browser.
 */
export function postLoginPath(host?: string): string {
  const h =
    host ?? (typeof window !== "undefined" ? window.location.hostname : "")
  return isMarketplaceHostname(h) ? "/marketplace/account" : "/account/activity"
}
