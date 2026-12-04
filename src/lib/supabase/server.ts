import { createServerClient, type CookieMethodsServer, type CookieMethodsServerDeprecated } from "@supabase/ssr"
import { cookies } from "next/headers"
import { createDisabledClient } from "./disabled-client"
import { authCookieOptions } from "./cookie-domain"

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return createDisabledClient()
  const cookieStore = cookies()
  return createServerClient(
    url,
    key,
    {
      cookies: {
        getAll() {
          try {
            return cookieStore.getAll()
          } catch {
            return []
          }
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, authCookieOptions(options ?? {}))
            )
          } catch {
            // cookies() may be readonly in certain contexts
          }
        },
      },
    }
  )
}

/**
 * Cookie-free client for PUBLIC READ-ONLY server components.
 * Because it never touches cookies(), pages using it can be statically
 * rendered / ISR-cached (revalidate) instead of dynamic SSR on every
 * request — this is the fix for slow page loads.
 * RLS: all public read policies are granted to anon, so reads work identically.
 */
export function createPublicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return createDisabledClient()
  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return []
      },
      setAll() {
        // read-only client — never writes cookies
      },
    },
  })
}

/**
 * Like createServerClient, but returns a disabled no-op client when Supabase
 * env vars are missing (e.g. during `next build` on Cloudflare/Vercel without
 * the vars set). Accepts the same cookie config object as createServerClient
 * so route handlers and middleware can pass request/response cookies.
 */
export function createServerClientSafe(
  cookieConfig: CookieMethodsServer | CookieMethodsServerDeprecated,
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return createDisabledClient()
  return createServerClient(url, key, { cookies: cookieConfig })
}
