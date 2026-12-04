import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isSameOrigin } from '@/lib/csrf';
import { auditLog } from '@/lib/audit-log';

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null
  const ua = request.headers.get("user-agent") || null
  const response = NextResponse.json({ success: true });
  let userId: string | null = null
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser()
    userId = user?.id ?? null
    await supabase.auth.signOut();
  } catch {
    // Proceed with clearing session regardless
  }
  void auditLog({ user_id: userId, action: "logout", entity_type: "auth", ip_address: ip, user_agent: ua })
  // Clear the Supabase auth cookie (chunked) in BOTH shapes it can exist in:
  // host-only (legacy) and shared `.techpivo.com` (cross-subdomain SSO), so a
  // logout on one subdomain also signs the visitor out of the other.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const ref = url ? new URL(url).hostname.split('.')[0] : ''
  const host = (request.headers.get('host') || '').toLowerCase().split(':')[0]
  const sharedDomain = host && host !== 'localhost' && host !== '127.0.0.1' ? '.techpivo.com' : undefined
  const baseNames = ref ? [`sb-${ref}-auth-token`, `sb-${ref}-auth-token-code-verifier`] : []
  const cookieNames = new Set<string>()
  for (const base of baseNames) {
    for (let i = 0; i < 5; i++) cookieNames.add(`${base}.${i}`)
    cookieNames.add(base)
  }
  for (const name of cookieNames) {
    response.cookies.set(name, '', { maxAge: 0, path: '/' })
    if (sharedDomain) response.cookies.set(name, '', { maxAge: 0, path: '/', domain: sharedDomain })
  }
  return response;
}
