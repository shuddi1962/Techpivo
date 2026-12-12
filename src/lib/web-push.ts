import { createClient } from '@/lib/supabase/admin'
import { sendWebPushEncrypted, type PushSubscriptionKeys } from './web-push-crypto'

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://techpivo.com'

function vapidConfiguredNow(): boolean {
  return !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
}

export function vapidConfigured(): boolean {
  return vapidConfiguredNow()
}

function ensureVapid() {
  if (!vapidConfiguredNow()) {
    throw new Error('VAPID keys are not configured (NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY)')
  }
}

/** Lazy-load the node `web-push` package (works on Vercel/Node). On Cloudflare
 *  Workers the package cannot load (it requires node's `https` module) and we
 *  fall back to the WebCrypto implementation in web-push-crypto.ts. The eval
 *  wrapper keeps bundlers from statically pulling `web-push` (and its node
 *  built-ins) into the Worker. */
let nodeWebPush: { default?: unknown; setVapidDetails: (...a: unknown[]) => void; sendNotification: (...a: unknown[]) => Promise<unknown> } | null | undefined
async function loadNodeWebPush() {
  if (nodeWebPush !== undefined) return nodeWebPush
  try {
    // eslint-disable-next-line no-eval
    const req = eval('require') as NodeRequire | undefined
    const mod = req ? (req('web-push') as typeof nodeWebPush) : null
    nodeWebPush = mod && typeof mod.sendNotification === 'function' ? mod : null
  } catch {
    nodeWebPush = null
  }
  return nodeWebPush
}

async function sendToEndpoint(sub: { endpoint: string; keys: PushSubscriptionKeys }, payload: string): Promise<void> {
  ensureVapid()
  const nodePush = await loadNodeWebPush()
  if (nodePush) {
    try {
      nodePush.setVapidDetails(
        'mailto:hello@techpivo.com',
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
        process.env.VAPID_PRIVATE_KEY,
      )
      await nodePush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
        payload,
        { TTL: 2419200 },
      )
      return
    } catch (e: unknown) {
      const statusCode = (e as { statusCode?: number })?.statusCode
      // Push-service verdicts (subscription gone) are authoritative - rethrow.
      if (statusCode === 404 || statusCode === 410) throw e
      // Anything else (node https unavailable, network hiccup) -> WebCrypto path.
    }
  }
  await sendWebPushEncrypted(sub.endpoint, sub.keys, payload)
}

async function deliverToAllSubscribers(
  payload: string,
  onError?: (error: unknown, endpoint: string) => void,
  audience?: string
): Promise<{ total: number; delivered: number; expired: number }> {
  const supabase = createClient()
  const { data: subs } = await supabase
    .from('push_subscriptions')
    .select('endpoint, p256dh, auth, device_type, browser')

  let filtered = subs || []
  if (audience && audience !== 'all') {
    const target = audience.toLowerCase()
    filtered = filtered.filter((s: { device_type?: string; browser?: string }) => {
      const device = (s.device_type || '').toLowerCase()
      const browser = (s.browser || '').toLowerCase()
      switch (target) {
        case 'desktop': return device !== 'mobile'
        case 'mobile': return device === 'mobile' || device === 'tablet'
        case 'chrome': return browser.includes('chrome')
        case 'firefox': return browser.includes('firefox')
        default: return true
      }
    })
  }

  if (!filtered.length) return { total: 0, delivered: 0, expired: 0 }

  const expired: string[] = []
  let delivered = 0

  await Promise.allSettled(
    filtered.map(async (sub: { endpoint: string; p256dh: string; auth: string }) => {
      try {
        await sendToEndpoint({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload)
        delivered++
      } catch (e: unknown) {
        const statusCode = (e as { statusCode?: number })?.statusCode
        if (statusCode === 410 || statusCode === 404) {
          expired.push(sub.endpoint)
        } else {
          onError?.(e, sub.endpoint)
        }
      }
    })
  )

  if (expired.length) {
    try {
      await supabase.from('push_subscriptions').delete().in('endpoint', expired)
    } catch {
      // best-effort cleanup
    }
  }

  return { total: filtered.length, delivered, expired: expired.length }
}

export async function sendPushNotification(post: {
  title: string; slug: string; excerpt: string; featured_image?: string
}): Promise<void> {
  ensureVapid()
  await deliverToAllSubscribers(
    JSON.stringify({
      title: post.title.slice(0, 80),
      body: (post.excerpt || '').slice(0, 100),
      url: `${SITE}/${post.slug}`,
      icon: `${SITE}/icon-192.png`,
      badge: `${SITE}/badge-72.png`,
      image: post.featured_image || undefined,
    })
  )
}

export async function sendRawPush(input: {
  title: string
  body: string
  url?: string
  image?: string
  audience?: string
}): Promise<{ total: number; delivered: number; expired: number }> {
  ensureVapid()
  return deliverToAllSubscribers(
    JSON.stringify({
      title: input.title.slice(0, 80),
      body: (input.body || '').slice(0, 120),
      url: input.url || SITE,
      icon: `${SITE}/icon-192.png`,
      badge: `${SITE}/badge-72.png`,
      image: input.image || undefined,
    }),
    undefined,
    input.audience
  )
}
