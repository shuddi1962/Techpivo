// Image watermarking - optional enhancement used by the (disabled) RSS
// ingest pipeline.
//
// `sharp` is a native Node addon: it works on Vercel/Node runtimes but cannot
// load inside Cloudflare Workers. The import is therefore done lazily behind a
// runtime guard: when sharp is unavailable the original bytes are returned
// unchanged so the calling pipeline keeps working (just without the corner
// watermark). No caller behaviour changes on Node.

const TEXT = 'Techpivo'

/** Load sharp without making it part of the module graph (eval-require keeps
 *  bundlers from statically analysing the dependency). Returns null when the
 *  runtime cannot provide it (e.g. Cloudflare Workers). */
async function loadSharp(): Promise<typeof import('sharp') | null> {
  try {
    // eslint-disable-next-line no-eval
    const req = eval('require') as NodeRequire | undefined
    if (!req) return null
    return req('sharp') as typeof import('sharp')
  } catch {
    return null
  }
}

export async function watermarkImage(input: any): Promise<Buffer> {
  const sharp = await loadSharp()
  if (!sharp) return Buffer.isBuffer(input) ? input : Buffer.from(input)

  try {
    const image = sharp(input)
    const meta = await image.metadata()
    const width = meta.width || 1200
    const height = meta.height || 800

    const svg = `<svg width="${width}" height="${height}">
    <text
      x="${width - 20}"
      y="${height - 20}"
      font-family="Arial, Helvetica, sans-serif"
      font-size="${Math.max(24, Math.round(width / 25))}"
      font-weight="bold"
      fill="rgba(255,255,255,0.45)"
      text-anchor="end"
      dominant-baseline="baseline"
    >${TEXT}</text>
  </svg>`

    const result = await image
      .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
      .toBuffer()

    return result
  } catch {
    return Buffer.isBuffer(input) ? input : Buffer.from(input)
  }
}
