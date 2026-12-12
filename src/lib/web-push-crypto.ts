// Web Push message encryption + VAPID (RFC 8291 / RFC 8292) implemented with
// WebCrypto so it runs on BOTH Node (Vercel) and Cloudflare Workers.
//
// Cloudflare Workers cannot use the `web-push` npm package (it depends on
// node's `https` module). `src/lib/web-push.ts` uses this module as its
// runtime when the node package is unavailable. The implementation is
// verified against the official RFC 8291 test vector in
// `src/lib/__tests__/web-push-crypto.test.ts`.

const textEncoder = new TextEncoder()

export function b64urlToBytes(input: string): Uint8Array {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/')
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
  const bin = atob(padded)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

export function bytesToB64url(bytes: Uint8Array | ArrayBuffer): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let bin = ''
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function concat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((n, a) => n + a.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const a of arrays) {
    out.set(a, offset)
    offset += a.length
  }
  return out
}

async function hmacSha256(keyBytes: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', keyBytes as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, data as BufferSource))
}

export interface PushKeyMaterial {
  ecdhSecret: Uint8Array
  authSecret: Uint8Array
  uaPublic: Uint8Array
  asPublic: Uint8Array
  salt: Uint8Array
}

/** RFC 8291 §3.4 key schedule (HKDF expanded into discrete HMAC steps). */
export async function derivePushKeys(input: PushKeyMaterial): Promise<{
  prkKey: Uint8Array
  ikm: Uint8Array
  prk: Uint8Array
  cek: Uint8Array
  nonce: Uint8Array
}> {
  const { ecdhSecret, authSecret, uaPublic, asPublic, salt } = input
  const prkKey = await hmacSha256(authSecret, ecdhSecret)
  const keyInfo = concat(textEncoder.encode('WebPush: info'), new Uint8Array([0]), uaPublic, asPublic)
  const ikm = await hmacSha256(prkKey, concat(keyInfo, new Uint8Array([1])))
  const prk = await hmacSha256(salt, ikm)
  const cekFull = await hmacSha256(prk, concat(textEncoder.encode('Content-Encoding: aes128gcm'), new Uint8Array([0]), new Uint8Array([1])))
  const nonceFull = await hmacSha256(prk, concat(textEncoder.encode('Content-Encoding: nonce'), new Uint8Array([0]), new Uint8Array([1])))
  return { prkKey, ikm, prk, cek: cekFull.slice(0, 16), nonce: nonceFull.slice(0, 12) }
}

export interface EncryptOptions {
  /** Deterministic tests: inject the sender (application server) key pair. */
  asKeys?: CryptoKeyPair
  /** Deterministic tests: inject the 16-byte salt. */
  salt?: Uint8Array
}

export interface PushSubscriptionKeys {
  p256dh: string
  auth: string
}

/** Encrypt a push payload per RFC 8291 ("aes128gcm" content coding). */
export async function encryptPushPayload(
  plaintext: string | Uint8Array,
  keys: PushSubscriptionKeys,
  opts: EncryptOptions = {},
): Promise<{ body: Uint8Array; asPublic: Uint8Array; salt: Uint8Array }> {
  const uaPublic = b64urlToBytes(keys.p256dh)
  const authSecret = b64urlToBytes(keys.auth)

  const asKeys =
    opts.asKeys ??
    ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair)
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', asKeys.publicKey))

  const uaPubKey = await crypto.subtle.importKey('raw', uaPublic as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaPubKey }, asKeys.privateKey, 256))

  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const { cek, nonce } = await derivePushKeys({ ecdhSecret, authSecret, uaPublic, asPublic, salt })

  const plain = typeof plaintext === 'string' ? textEncoder.encode(plaintext) : plaintext
  const record = concat(plain, new Uint8Array([2])) // padding delimiter 0x02

  const cekKey = await crypto.subtle.importKey('raw', cek as BufferSource, { name: 'AES-GCM' }, false, ['encrypt'])
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, cekKey, record as BufferSource))

  // aes128gcm header: salt(16) || rs(4096, BE) || idlen(65) || keyid(as_public)
  const rs = new Uint8Array([0x00, 0x00, 0x10, 0x00])
  const idlen = new Uint8Array([0x41])
  const header = concat(salt, rs, idlen, asPublic)

  return { body: concat(header, ciphertext), asPublic, salt }
}

/** RFC 8292 VAPID Authorization header value (ES256 JWT). */
export async function vapidAuthHeader(endpoint: string, subject = 'mailto:hello@techpivo.com'): Promise<string> {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const priv = process.env.VAPID_PRIVATE_KEY
  if (!pub || !priv) throw new Error('VAPID keys are not configured (NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY)')

  const der = (() => {
    // Accept raw base64url/base64 DER or a PEM-wrapped PKCS8 key.
    const trimmed = priv.trim()
    if (trimmed.includes('-----BEGIN')) {
      const b64 = trimmed
        .replace(/\\n/g, '\n')
        .replace(/-----BEGIN[^-]+-----/, '')
        .replace(/-----END[^-]+-----/, '')
        .replace(/\s+/g, '')
      return b64urlToBytes(b64.replace(/\+/g, '-').replace(/\//g, '_'))
    }
    return b64urlToBytes(trimmed)
  })()

  const key = await crypto.subtle.importKey('pkcs8', der as BufferSource, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])

  const aud = new URL(endpoint).origin
  const now = Math.floor(Date.now() / 1000)
  const header = bytesToB64url(textEncoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = bytesToB64url(textEncoder.encode(JSON.stringify({ aud, exp: now + 43200, iat: now, sub: subject })))
  const signingInput = `${header}.${claims}`
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, textEncoder.encode(signingInput))
  return `vapid t=${signingInput}.${bytesToB64url(sig)}, k=${pub}`
}

/** Error surfaced to callers; `statusCode` mirrors the `web-push` package so
 *  existing 404/410 expired-subscription handling keeps working. */
export class WebPushError extends Error {
  statusCode: number
  constructor(message: string, statusCode: number) {
    super(message)
    this.name = 'WebPushError'
    this.statusCode = statusCode
  }
}

/** Encrypt + POST a push message to the push service endpoint. */
export async function sendWebPushEncrypted(
  endpoint: string,
  keys: PushSubscriptionKeys,
  payload: string,
): Promise<void> {
  const { body } = await encryptPushPayload(payload, keys)
  const auth = await vapidAuthHeader(endpoint)
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      TTL: '2419200',
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      Authorization: auth,
    },
    body: body as BodyInit,
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) {
    throw new WebPushError(`Push service responded ${res.status}`, res.status)
  }
}
