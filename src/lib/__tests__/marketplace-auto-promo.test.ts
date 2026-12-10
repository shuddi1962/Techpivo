import { describe, expect, it } from "vitest"
import { DEFAULT_AUTO_PROMO, parseAutoPromo } from "@/lib/marketplace-auto-promo"

describe("parseAutoPromo", () => {
  it("returns defaults for junk input", () => {
    const s = parseAutoPromo(null)
    expect(s.enabled).toBe(true)
    expect(s.sharePct).toBe(DEFAULT_AUTO_PROMO.sharePct)
    expect(s.minPct).toBe(DEFAULT_AUTO_PROMO.minPct)
    expect(s.maxPct).toBe(DEFAULT_AUTO_PROMO.maxPct)
    expect(s.days).toBe(DEFAULT_AUTO_PROMO.days)
    expect(s.excludeCategories).toEqual([])
  })

  it("clamps out-of-range numbers", () => {
    const s = parseAutoPromo({ sharePct: 500, minPct: 0, maxPct: 999, days: 0 })
    expect(s.sharePct).toBe(60)
    expect(s.minPct).toBe(1)
    expect(s.maxPct).toBe(75)
    expect(s.days).toBe(1)
  })

  it("keeps enabled=false and excludes non-strings", () => {
    const s = parseAutoPromo({ enabled: false, excludeCategories: ["a", 1, null, "b"] })
    expect(s.enabled).toBe(false)
    expect(s.excludeCategories).toEqual(["a", "b"])
  })

  it("preserves lastRotation day string", () => {
    const s = parseAutoPromo({ lastRotation: "2026-12-10" })
    expect(s.lastRotation).toBe("2026-12-10")
  })
})
