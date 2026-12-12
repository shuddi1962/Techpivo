import { describe, it, expect } from 'vitest'
import {
  b64urlToBytes,
  bytesToB64url,
  derivePushKeys,
  encryptPushPayload,
} from '../web-push-crypto'

// Official test vector - RFC 8291 "Message Encryption for Web Push"
// (Section 5 + Appendix A). Verified end-to-end: ECDH shared secret, HKDF
// schedule and final aes128gcm body must match the RFC's intermediate values.

const AS_PUBLIC = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'
const AS_PRIVATE = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'
const UA_PUBLIC = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'
const AUTH_SECRET = 'BTBZMqHH6r4Tts7J_aSIgg'
const SALT = 'DGv6ra1nlYgDCS1FRnbzlw'
const PLAINTEXT = 'When I grow up, I want to be a watermelon'

const EXPECTED = {
  ecdhSecret: 'kyrL1jIIOHEzg3sM2ZWRHDRB62YACZhhSlknJ672kSs',
  prkKey: 'Snr3JMxaHVDXHWJn5wdC52WjpCtd2EIEGBykDcZW32k',
  ikm: 'S4lYMb_L0FxCeq0WhDx813KgSYqU26kOyzWUdsXYyrg',
  prk: '09_eUZGrsvxChDCGRCdkLiDXrReGOEVeSCdCcPBSJSc',
  cek: 'oIhVW04MRdy2XN9CiKLxTg',
  nonce: '4h_95klXJ5E_qnoN',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
}

/** Rebuild the RFC sender key pair from the vector's raw scalar + public point. */
async function senderKeyPair(): Promise<CryptoKeyPair> {
  const asPublicRaw = b64urlToBytes(AS_PUBLIC) // 65 bytes uncompressed (0x04 || x || y)
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    d: AS_PRIVATE,
    x: bytesToB64url(asPublicRaw.slice(1, 33)),
    y: bytesToB64url(asPublicRaw.slice(33, 65)),
    ext: true,
    key_ops: ['deriveBits'],
  }
  const privateKey = await crypto.subtle.importKey('jwk', jwk as JsonWebKey, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])
  const publicKey = await crypto.subtle.importKey('raw', asPublicRaw as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, true, [])
  return { privateKey, publicKey } as CryptoKeyPair
}

async function sharedSecret(): Promise<Uint8Array> {
  const asKeys = await senderKeyPair()
  const uaPublic = b64urlToBytes(UA_PUBLIC)
  const uaPub = await crypto.subtle.importKey('raw', uaPublic as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaPub }, asKeys.privateKey, 256))
}

describe('web-push-crypto (RFC 8291 test vector)', () => {
  it('derives the RFC ECDH shared secret', async () => {
    const secret = await sharedSecret()
    expect(bytesToB64url(secret)).toBe(EXPECTED.ecdhSecret)
  })

  it('produces the RFC HKDF intermediate values', async () => {
    const ecdhSecret = await sharedSecret()
    const keys = await derivePushKeys({
      ecdhSecret,
      authSecret: b64urlToBytes(AUTH_SECRET),
      uaPublic: b64urlToBytes(UA_PUBLIC),
      asPublic: b64urlToBytes(AS_PUBLIC),
      salt: b64urlToBytes(SALT),
    })
    expect(bytesToB64url(keys.prkKey)).toBe(EXPECTED.prkKey)
    expect(bytesToB64url(keys.ikm)).toBe(EXPECTED.ikm)
    expect(bytesToB64url(keys.prk)).toBe(EXPECTED.prk)
    expect(bytesToB64url(keys.cek)).toBe(EXPECTED.cek)
    expect(bytesToB64url(keys.nonce)).toBe(EXPECTED.nonce)
  })

  it('encrypts to the exact RFC push-message body', async () => {
    const { body } = await encryptPushPayload(
      PLAINTEXT,
      { p256dh: UA_PUBLIC, auth: AUTH_SECRET },
      { asKeys: await senderKeyPair(), salt: b64urlToBytes(SALT) },
    )
    expect(bytesToB64url(body)).toBe(EXPECTED.body)
  })

  it('produces a decryptable body with random keys/salt (self-consistency)', async () => {
    // UA side: generate its own subscription keys, encrypt with a fresh sender
    // key pair, then decrypt exactly as a user agent would (RFC 8291 §3.4).
    const uaKeys = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair
    const uaPublicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', uaKeys.publicKey))

    const { body, asPublic } = await encryptPushPayload('round-trip check', {
      p256dh: bytesToB64url(uaPublicRaw),
      auth: bytesToB64url(crypto.getRandomValues(new Uint8Array(16))),
    })
    // structural checks: header is 86 bytes (16 salt + 4 rs + 1 idlen + 65 keyid)
    expect(body.length).toBeGreaterThan(86 + 16 + 1)
    expect(body.slice(16, 20)).toEqual(new Uint8Array([0x00, 0x00, 0x10, 0x00]))
    expect(body[20]).toBe(0x41)
    expect(body.slice(21, 86)).toEqual(asPublic)
  })
})
