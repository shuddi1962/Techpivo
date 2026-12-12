// Google Indexing API client.
//
// Implemented with plain `fetch` + WebCrypto so it runs on both Node (Vercel)
// and Cloudflare Workers without the `googleapis` package (which is enormous
// and depends on Node-only crypto). Behaviour is identical to the previous
// googleapis-based client: when the service-account credentials are absent the
// calls fail gracefully and queue items are marked `failed`.
//
// Credentials (server-side only):
//   GOOGLE_SERVICE_ACCOUNT_EMAIL
//   GOOGLE_PRIVATE_KEY   (PEM, \n escaped)

import { createClient } from '@/lib/supabase/admin'

const SCOPE = 'https://www.googleapis.com/auth/indexing'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const PUBLISH_URL = 'https://indexing.googleapis.com/v3/urlNotifications:publish'

function credsConfigured(): boolean {
  return !!(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY)
}

function pemToDer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s+/g, '')
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

function b64url(input: ArrayBuffer | Uint8Array | string): string {
  let bytes: Uint8Array
  if (typeof input === 'string') bytes = new TextEncoder().encode(input)
  else if (input instanceof Uint8Array) bytes = input
  else bytes = new Uint8Array(input)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function getAccessToken(): Promise<string | null> {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL
  const pem = process.env.GOOGLE_PRIVATE_KEY
  if (!email || !pem) return null

  const iat = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = b64url(
    JSON.stringify({
      iss: email,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat,
      exp: iat + 3600,
    }),
  )
  const signingInput = `${header}.${claims}`

  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(pem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(signingInput))
  const assertion = `${signingInput}.${b64url(sig)}`

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) return null
  const data = (await res.json()) as { access_token?: string }
  return data.access_token || null
}

export async function submitToGoogleIndexing(url: string): Promise<boolean> {
  try {
    if (!credsConfigured()) return false
    const token = await getAccessToken()
    if (!token) return false
    const res = await fetch(PUBLISH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ url, type: 'URL_UPDATED' }),
      signal: AbortSignal.timeout(15000),
    })
    return res.ok
  } catch (e) {
    console.warn('[Google Indexing]', url.slice(-40), String(e).slice(0, 80))
    return false
  }
}

export async function processPendingIndexingQueue(): Promise<void> {
  const supabase = createClient()
  const { data: pending } = await supabase
    .from('google_indexing_queue')
    .select('id, url')
    .eq('status', 'pending')

  if (!pending?.length) return

  for (const item of pending) {
    const ok = await submitToGoogleIndexing(item.url)
    await supabase
      .from('google_indexing_queue')
      .update({
        status: ok ? 'submitted' : 'failed',
        submitted_at: new Date().toISOString(),
      })
      .eq('id', item.id)
    await new Promise((r) => setTimeout(r, 500))
  }
}
