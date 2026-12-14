import { createServerClientSafe } from "@/lib/supabase/server"
import { sharedCookieDomain } from "@/lib/supabase/cookie-domain"
import { NextResponse, type NextRequest } from "next/server"
import { MARKETPLACE_DOMAIN, MAIN_DOMAIN } from "@/lib/constants"

/** Detect whether the incoming request targets the marketplace subdomain. */
function isMarketplaceHost(host: string): boolean {
  // Strip any ":port" suffix - local/dev requests carry a port in Host and
  // must still match (production never sends one).
  const h = host.toLowerCase().split(":")[0]
  return h === MARKETPLACE_DOMAIN || h.endsWith(`.${MARKETPLACE_DOMAIN}`)
}

/** Cloudflare Workers preview hostnames (*.workers.dev) - used for pre-cutover
 *  migration testing only. On these hosts the /marketplace/* legacy redirect to
 *  the production subdomain must NOT fire, otherwise the preview could never
 *  render the marketplace. Production hosts are unaffected. */
function isPreviewHost(host: string): boolean {
  return host.toLowerCase().split(":")[0].endsWith(".workers.dev")
}

/** Build a 301 redirect from old /marketplace/* path to shop.techpivo.com/* */
function marketplaceRedirect(request: NextRequest): NextResponse | null {
  const { pathname, search } = request.nextUrl
  if (!pathname.startsWith("/marketplace")) return null

  // Strip the prefix so shop.techpivo.com/cart maps back to /marketplace/cart
  // via the rewrite below - but when the stripped path collides with a SHARED
  // prefix (/account, /category, ...) the rewrite would never restore it and
  // the visitor would land on the main-site page instead of the storefront's
  // own page (e.g. /marketplace/account must reach the Market dashboard, not
  // the main TechPivo account). Keep the full /marketplace path in that case.
  const stripped = pathname.replace(/^\/marketplace/, "") || "/"
  const targetPath = isSharedPath(stripped) ? pathname : stripped
  return NextResponse.redirect(`https://${MARKETPLACE_DOMAIN}${targetPath}${search}`, 301)
}

/** Paths that are shared between main site and marketplace and must NOT
 *  be rewritten when the marketplace subdomain is hit. */
const SHARED_PREFIXES = [
  "/api",
  "/_next",
  "/admin",
  "/auth",
  "/account",
  "/tools",
  "/community",
  "/answers",
  "/u/",
  "/tag",
  "/category",
  "/series",
  "/author",
  "/search",
  "/about",
  "/contact",
  "/privacy-policy",
  "/terms-of-use",
  "/cookies-policy",
  "/disclaimer",
  "/editorial-policy",
  "/corrections-policy",
  "/advertise",
  "/links",
  "/newsletter",
  "/subscribe",
  "/unsubscribe",
  "/connect",
  "/data-deletion",
  "/feed",
  "/media",
  "/preview",
  "/signup",
  "/login",
  "/marketplace",
  "/robots.txt",
  "/sitemap.xml",
  "/rss.xml",
  "/favicon.ico",
  "/icon.svg",
  "/icon.png",
  "/icon-192.png",
  "/og-home.png",
  "/logo.svg",
  "/logo-light.svg",
  "/manifest.json",
  "/badge.png",
  "/badge-72.png",
  "/llms.txt",
]

function isSharedPath(pathname: string): boolean {
  return SHARED_PREFIXES.some((p) => pathname === p || pathname.startsWith(p))
}

export async function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/cgi-sys")) {
    return new NextResponse("Gone", { status: 410 })
  }

  const host = request.headers.get("host") || ""
  const isMarketplace = isMarketplaceHost(host)
  const { pathname, search } = request.nextUrl

  // Skip static asset requests entirely.
  if (
    pathname.startsWith("/_next") ||
    /\.(ico|png|jpg|jpeg|svg|webp|avif|css|js|woff2?|json|xml|txt)$/i.test(
      pathname,
    )
  ) {
    const response = NextResponse.next({ request })
    if (isMarketplace) response.headers.set("x-marketplace", "1")
    return response
  }

  // Legacy redirect: techpivo.com/marketplace/* → shop.techpivo.com/* (301, SEO-preserving).
  if (!isMarketplace && !isPreviewHost(host)) {
    const legacy = marketplaceRedirect(request)
    if (legacy) return legacy
  }

  // Host-based rewrite: shop.techpivo.com/<path> → /marketplace/<path>
  // so the marketplace subdomain serves the marketplace at its root.
  // Shared paths (API, admin, auth, tools, main-site pages, etc.) are left alone.
  if (isMarketplace && !pathname.startsWith("/marketplace") && !isSharedPath(pathname)) {
    return NextResponse.rewrite(
      new URL(`/marketplace${pathname === "/" ? "" : pathname}${search}`, request.url),
    )
  }

  const response = NextResponse.next({ request })

  // Tag marketplace requests so downstream route handlers know.
  if (isMarketplace) {
    response.headers.set("x-marketplace", "1")
  }

  // API/XHR requests must never be redirected to the HTML login page.
  const isRsc = request.headers.get("rsc") === "1"
  const accept = request.headers.get("accept") || ""
  if (!isRsc && !accept.includes("text/html")) {
    return response
  }

  const supabase = createServerClientSafe({
    getAll() {
      return request.cookies.getAll()
    },
    setAll(cookiesToSet: Array<{ name: string; value: string; options?: Record<string, unknown> }>) {
      cookiesToSet.forEach(({ name, value, options }) => {
        // Scope Supabase auth cookies to .techpivo.com so one login session is
        // shared across techpivo.com and shop.techpivo.com (host-only cookies
        // made a login on one subdomain invisible to the other). On localhost /
        // loopback no domain is attached - browsers reject Domain=.techpivo.com
        // there and the session would silently fail to persist.
        const cookieOptions: Record<string, unknown> = { ...options }
        if (!cookieOptions.domain) {
          const domain = sharedCookieDomain(host)
          if (domain) cookieOptions.domain = domain
        }
        response.cookies.set(name, value, cookieOptions)
      })
    },
  })

  // Anonymous visitors carry no Supabase auth cookies - skip the auth
  // round-trip entirely (it cost a network call on EVERY HTML page view).
  const hasAuthCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-"))
  let user: { id: string } | null = null
  if (hasAuthCookie) {
    try {
      const { data } = await supabase.auth.getUser()
      user = data.user
    } catch {
      user = null
    }
  }

  const isAdminPath = pathname.startsWith("/admin")
  const isAdminLogin = pathname === "/admin/login"

  if (!user) {
    if (isAdminPath && !isAdminLogin) {
      const url = request.nextUrl.clone()
      url.pathname = "/admin/login"
      return NextResponse.redirect(url)
    }
  } else {
    if (isAdminPath) {
      let hasAccess = false
      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single()
        hasAccess = !!profile && ["admin", "editor", "author"].includes(profile.role)
      } catch {
        hasAccess = false
      }
      if (isAdminLogin) {
        if (hasAccess) {
          const url = request.nextUrl.clone()
          url.pathname = "/admin"
          return NextResponse.redirect(url)
        }
      } else if (!hasAccess) {
        const url = request.nextUrl.clone()
        url.pathname = "/"
        return NextResponse.redirect(url)
      }
    }
  }

  return response
}

export const config = {
  matcher: ["/((?!_next).*)"],
}
