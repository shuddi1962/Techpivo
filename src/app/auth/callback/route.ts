import { NextRequest, NextResponse } from "next/server"
import { createServerClientSafe } from "@/lib/supabase/server"
import { authCookieOptions } from "@/lib/supabase/cookie-domain"
import { postLoginPath } from "@/lib/auth-redirect"
import type { EmailOtpType } from "@supabase/supabase-js"

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get("code")
  const tokenHash = searchParams.get("token_hash")
  const type = searchParams.get("type") as EmailOtpType | null
  const requestedNext = searchParams.get("next")

  const isAuthPath = (path: string) => path.startsWith("/auth/") || path.startsWith("/admin/login")
  const hasExplicitNext = !!requestedNext && !isAuthPath(requestedNext)
  // Default destination per host: the shop's own dashboard on
  // shop.techpivo.com, the main account area everywhere else. The Host
  // header (not nextUrl.hostname) is authoritative - it is what the
  // middleware's marketplace detection uses too.
  const host = request.headers.get("host") ?? ""
  const next = hasExplicitNext ? requestedNext : postLoginPath(host)

  const response = NextResponse.redirect(`${origin}${next}`)
  const supabase = createServerClientSafe({
    getAll() { return request.cookies.getAll() },
    setAll(cookiesToSet: Array<{ name: string; value: string; options?: Record<string, unknown> }>) {
      cookiesToSet.forEach(({ name, value, options }) =>
        response.cookies.set(name, value, authCookieOptions(options ?? {}, host)),
      )
    },
  })

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      // Supabase's verify page redirects back with ONLY `code` (PKCE) — no `type`
      // param, so the session's identity provider tells us which flow completed:
      // "email" = signup confirmation → success page; OAuth providers = login.
      const provider = data.session?.user.app_metadata?.provider
      if (!hasExplicitNext && provider === "email") {
        return NextResponse.redirect(`${origin}/auth/success`)
      }
      return response
    }
  } else if (tokenHash && type) {
    // Custom email template flow: the app receives token_hash + type directly.
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
    if (!error) return response
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_error`)
}
