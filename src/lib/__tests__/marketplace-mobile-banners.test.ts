import { describe, it, expect } from "vitest"
import {
  parseMobileBanners,
  EMPTY_MOBILE_BANNER_SETTINGS,
  DEFAULT_MOBILE_BANNER_TRANSITION,
} from "@/lib/marketplace-mobile-banners"

describe("parseMobileBanners", () => {
  it("returns full defaults for undefined / junk input", () => {
    for (const raw of [undefined, null, 42, "x", {}]) {
      const s = parseMobileBanners(raw)
      expect(Array.isArray(s.banners)).toBe(true)
      expect(s.upload.acceptedFormats.length).toBeGreaterThan(0)
      expect(s.transition.effect).toBe(DEFAULT_MOBILE_BANNER_TRANSITION.effect)
    }
  })

  it("unwraps the API envelope shape { banners: <settings> } defensively", () => {
    // The admin API responds { banners: parseMobileBanners(value) } - the tab
    // must unwrap before storing. parseMobileBanners(settings-object) is
    // idempotent, so re-parsing the unwrapped value is safe.
    const settings = parseMobileBanners(undefined)
    const envelope = { banners: settings }
    const reparsed = parseMobileBanners((envelope as { banners?: unknown }).banners)
    expect(reparsed).toEqual(settings)
  })

  it("accepts the legacy array format", () => {
    const s = parseMobileBanners([
      { id: "a", name: "A", image: "https://x/a.jpg", link: "", enabled: true, order: 0 },
    ])
    expect(s.banners).toHaveLength(1)
    expect(s.banners[0].name).toBe("A")
    expect(s.upload).toEqual(EMPTY_MOBILE_BANNER_SETTINGS.upload)
  })

  it("keeps parse idempotent for object format", () => {
    const once = parseMobileBanners({
      banners: [{ id: "b", name: "B", image: "https://x/b.jpg", link: "#top", enabled: false, order: 3 }],
      transition: { effect: "fade", intervalSec: 9 },
      upload: { quality: 0.5 },
    })
    const twice = parseMobileBanners(once)
    expect(twice).toEqual(once)
    expect(twice.banners[0].enabled).toBe(false)
    expect(twice.transition.intervalSec).toBe(9)
    expect(twice.upload.quality).toBe(0.5)
  })
})
