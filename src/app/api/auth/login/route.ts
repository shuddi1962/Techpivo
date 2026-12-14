import { NextRequest, NextResponse } from "next/server"
import { createServerClientSafe } from "@/lib/supabase/server"
import { authCookieOptions } from "@/lib/supabase/cookie-domain"
import { checkRateLimit, resetRateLimit } from "@/lib/rate-limiter"
import { isSameOrigin } from "@/lib/csrf"
import { auditLog } from "@/lib/audit-log"
import { verifyTurnstile } from "@/lib/turnstile"

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request blocked" }, { status: 403 })
  }
  const forwarded = request.headers.get("x-forwarded-for")
  const ip = forwarded?.split(",")[0]?.trim() || "127.0.0.1"
  const ua = request.headers.get("user-agent") || null
  const key = `login:${ip}`

  const { allowed, cooldown } = checkRateLimit(key)
  if (!allowed) {
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${cooldown}s.`, cooldown },
      { status: 429 }
    )
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body.email !== "string" || typeof body.password !== "string") {
    return NextResponse.json({ error: "Email and password are required" }, { status: 400 })
  }
  const { email, password } = body

  if (!(await verifyTurnstile(typeof body.turnstileToken === "string" ? body.turnstileToken : null))) {
    return NextResponse.json({ error: "Security check failed. Please try again." }, { status: 400 })
  }

  const response = NextResponse.json({ success: true })

  const supabase = createServerClientSafe({
    getAll() { return request.cookies.getAll() },
    setAll(cookiesToSet: Array<{ name: string; value: string; options?: Record<string, unknown> }>) {
      cookiesToSet.forEach(({ name, value, options }) =>
        response.cookies.set(name, value, authCookieOptions(options ?? {}, request.headers.get("host") ?? "")),
      )
    },
  })

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    void auditLog({ action: "login_failed", entity_type: "auth", details: { email, reason: error.message }, ip_address: ip, user_agent: ua })
    // GoTrue can answer with an empty/garbled body when the database is
    // overloaded; supabase-js then surfaces the raw body ("{}") as the
    // message. Show a human message instead of leaking that to the form.
    const raw = typeof error.message === "string" ? error.message.trim() : ""
    const friendly = !raw || raw === "{}" || raw.startsWith("{") || raw.startsWith("<")
      ? "Sign-in is temporarily unavailable. Please try again in a minute."
      : raw
    return NextResponse.json({ error: friendly }, { status: 401 })
  }

  resetRateLimit(key)
  void auditLog({ user_id: data.user?.id, action: "login", entity_type: "auth", ip_address: ip, user_agent: ua })
  return response
}
