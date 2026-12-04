/**
 * CSRF defense for cookie-based sessions.
 *
 * Same-origin JSON requests are protected by CORS preflight, but form-encoded
 * and multipart POSTs (login, upload) send cookies without preflight. Browsers
 * attach an Origin header to all cross-origin POSTs, so we reject state-changing
 * requests whose Origin is present but not in the allowlist. Requests without an
 * Origin header (curl, cron, server-to-server) are allowed.
 */
const ALLOWED_ORIGINS = new Set<string>([
  'https://techpivo.com',
  'https://www.techpivo.com',
  'https://shop.techpivo.com',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  ...(process.env.NEXT_PUBLIC_SITE_URL ? [process.env.NEXT_PUBLIC_SITE_URL] : []),
  ...(process.env.NEXT_PUBLIC_APP_URL ? [process.env.NEXT_PUBLIC_APP_URL] : []),
])

/**
 * First-party hostnames. An Origin whose parsed hostname is exactly one of
 * these is trusted on any scheme/port (covers the shop subdomain and local
 * dev servers on non-standard ports like :3123/:3199). Exact-string matching
 * alone missed `https://shop.techpivo.com`, which 403'd every state-changing
 * POST (admin login, admin saves, checkout) coming from the storefront.
 */
const ALLOWED_HOSTNAMES = new Set<string>([
  'techpivo.com',
  'www.techpivo.com',
  'shop.techpivo.com',
  'localhost',
  '127.0.0.1',
])

/** Returns true when the request Origin is absent or matches the allowlist. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true
  if (ALLOWED_ORIGINS.has(origin)) return true
  try {
    return ALLOWED_HOSTNAMES.has(new URL(origin).hostname)
  } catch {
    return false
  }
}

/** Returns a 403 JSON response when the request is a cross-origin state change. */
export function assertSameOrigin(request: Request): boolean {
  if (isSameOrigin(request)) return true
  console.warn('[csrf] blocked cross-origin request from', request.headers.get('origin'))
  return false
}
