import { headers } from "next/headers"
import { COOKIE_DOMAIN } from "@/lib/constants"

/**
 * True when the current request comes from a local dev host (localhost or a
 * loopback IP, any port). Shared auth cookies must NOT be domain-scoped there
 * - browsers reject `Domain=.techpivo.com` on localhost and the session would
 * silently fail to persist.
 */
function isLocalHost(host: string): boolean {
  const h = host.toLowerCase().split(":")[0]
  return h === "" || h === "localhost" || h === "127.0.0.1"
}

/**
 * Scope auth cookies to `.techpivo.com` so one login works across
 * techpivo.com and shop.techpivo.com (the middleware already re-scopes them
 * the same way on refresh). Without this, a login performed on one subdomain
 * set host-only cookies and the other subdomain saw the visitor as logged out
 * - e.g. the admin dashboard was unreachable from shop.techpivo.com.
 */
export function sharedCookieDomain(host?: string): string | undefined {
  if (host !== undefined) return isLocalHost(host) ? undefined : COOKIE_DOMAIN
  try {
    return sharedCookieDomain(headers().get("host") || "")
  } catch {
    return undefined
  }
}

/** Merge the shared auth-cookie domain into Supabase cookie options. */
export function authCookieOptions<T extends Record<string, unknown>>(
  options: T,
  host?: string,
): T & { domain?: string } {
  const domain = sharedCookieDomain(host)
  return domain ? { ...options, domain } : options
}
