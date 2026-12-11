import { NextRequest, NextResponse } from "next/server"

export const dynamic = "force-dynamic"

// TechPivo Market image proxy — supplier CDN hostnames must never appear
// on the storefront (img src, hover preview, view-source). Clients embed an
// opaque ?t= reference (base64url of the upstream URL); only explicit image
// hosts are allowed through, everything else 404s.
const ALLOW = [/\.cjdropshipping\.com$/i, /(^|\.)images\.pexels\.com$/i]

// Neutral branded placeholder served when the upstream CDN fails — the img
// box keeps its shape instead of showing the browser's broken-image glyph.
const PLACEHOLDER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect width="400" height="400" fill="#F1F5F9"/><g fill="none" stroke="#CBD5E1" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"><rect x="110" y="130" width="180" height="140" rx="14"/><circle cx="165" cy="185" r="18"/><path d="M120 250l55-50 35 30 30-25 40 45"/></g></svg>`

function placeholder(): NextResponse {
  return new NextResponse(PLACEHOLDER_SVG, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=3600",
    },
  })
}

function decodeRef(t: string): string | null {
  try {
    const b64 = t.replace(/-/g, "+").replace(/_/g, "/")
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4)
    const raw = Buffer.from(padded, "base64").toString("utf-8")
    return decodeURIComponent(raw)
  } catch {
    return null
  }
}

// Some supplier CDNs serve perfectly valid images with a wrong or generic
// content-type (binary/octet-stream). Sniff the magic bytes instead of
// placeholdering a real photo - that was the "products without images" bug.
function sniffImage(buf: Buffer): string | null {
  if (buf.length < 12) return null
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg"
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png"
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return "image/gif"
  if (buf[0] === 0x42 && buf[1] === 0x4d) return "image/bmp"
  if (buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") return "image/webp"
  const head = buf.toString("latin1", 0, Math.min(buf.length, 300)).toLowerCase()
  if (head.includes("<svg") || head.startsWith("<?xml")) return "image/svg+xml"
  return null
}

export async function GET(req: NextRequest) {
  const t = new URL(req.url).searchParams.get("t")
  if (!t) return new NextResponse("Missing image", { status: 404 })
  const upstreamUrl = decodeRef(t)
  if (!upstreamUrl) return new NextResponse("Bad image reference", { status: 404 })
  let url: URL
  try {
    url = new URL(upstreamUrl)
  } catch {
    return new NextResponse("Bad image URL", { status: 404 })
  }
  if (url.protocol !== "https:" || !ALLOW.some((re) => re.test(url.hostname))) {
    return new NextResponse("Host not allowed", { status: 404 })
  }
  try {
    const upstream = await fetch(url.toString(), {
      headers: { "User-Agent": "TechPivo-Market/1.0", Accept: "image/*" },
      signal: AbortSignal.timeout(15000),
    })
    if (!upstream.ok || !upstream.body) {
      return placeholder()
    }
    const ct = upstream.headers.get("content-type") || "image/jpeg"
    let outType = ct
    let body: BodyInit = upstream.body
    if (!ct.startsWith("image/")) {
      // Wrong/missing upstream content-type: sniff the actual bytes before
      // giving up and serving the placeholder.
      const buf = Buffer.from(await upstream.arrayBuffer())
      const sniffed = sniffImage(buf)
      if (!sniffed) return placeholder()
      outType = sniffed
      body = buf
    }
    return new NextResponse(body, {
      headers: {
        "Content-Type": outType,
        // Edge-cache every supplier image aggressively: the proxy is the
        // single biggest first-paint cost on category/product pages.
        "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000, immutable",
      },
    })
  } catch {
    return placeholder()
  }
}
