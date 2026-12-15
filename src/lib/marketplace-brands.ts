// TechPivo Market — live brand detection from the real catalog.
// Brands are NEVER hardcoded into the storefront: tiles, search and the
// sidebar brand filter all derive from product names/descriptions, so a
// newly imported brand appears on its own (homepage realtime + 30s poll
// pick it up with no code change).

import {
  siAcer,
  siApple,
  siAsus,
  siBeats,
  siBose,
  siBosch,
  siCorsair,
  siDell,
  siHp,
  siHuawei,
  siHyperx,
  siIntel,
  siJbl,
  siLenovo,
  siLg,
  siNikon,
  siPanasonic,
  siRazer,
  siSamsung,
  siSeagate,
  siSennheiser,
  siSharp,
  siSiemens,
  siSony,
  siSteelseries,
  siToshiba,
  siUbiquiti,
  siXiaomi,
} from "simple-icons"

export interface BrandDef {
  name: string
  aliases: string[]
  /** Official vector path (simple-icons). Absent = styled wordmark tile. */
  path?: string
  /** Official brand color (hex). */
  color: string
  lowercase?: boolean
}

export const KNOWN_BRANDS: BrandDef[] = [
  { name: "Samsung", aliases: ["samsung"], path: siSamsung.path, color: `#${siSamsung.hex}` },
  // Sony's registered brand color is white — render the monochrome
  // wordmark in black, as Sony does on light surfaces.
  { name: "Sony", aliases: ["sony"], path: siSony.path, color: "#111111" },
  { name: "Intel", aliases: ["intel"], path: siIntel.path, color: `#${siIntel.hex}` },
  { name: "JBL", aliases: ["jbl"], path: siJbl.path, color: `#${siJbl.hex}` },
  { name: "Xiaomi", aliases: ["xiaomi", "mi"], path: siXiaomi.path, color: `#${siXiaomi.hex}` },
  { name: "Apple", aliases: ["apple", "iphone", "ipad", "macbook", "airpods"], path: siApple.path, color: "#111111" },
  { name: "Huawei", aliases: ["huawei"], path: siHuawei.path, color: `#${siHuawei.hex}` },
  { name: "Lenovo", aliases: ["lenovo", "thinkpad"], path: siLenovo.path, color: `#${siLenovo.hex}` },
  { name: "Dell", aliases: ["dell"], path: siDell.path, color: `#${siDell.hex}` },
  { name: "HP", aliases: ["hp", "hewlett", "packard"], path: siHp.path, color: `#${siHp.hex}` },
  { name: "Nikon", aliases: ["nikon"], path: siNikon.path, color: "#B58900" },
  { name: "Asus", aliases: ["asus", "rog"], path: siAsus.path, color: "#111111" },
  { name: "Acer", aliases: ["acer"], path: siAcer.path, color: `#${siAcer.hex}` },
  { name: "LG", aliases: ["lg"], path: siLg.path, color: `#${siLg.hex}` },
  { name: "Panasonic", aliases: ["panasonic"], path: siPanasonic.path, color: `#${siPanasonic.hex}` },
  { name: "Toshiba", aliases: ["toshiba"], path: siToshiba.path, color: `#${siToshiba.hex}` },
  { name: "Sharp", aliases: ["sharp", "aquos"], path: siSharp.path, color: "#4D7C0F" },
  { name: "Siemens", aliases: ["siemens"], path: siSiemens.path, color: `#${siSiemens.hex}` },
  { name: "Bosch", aliases: ["bosch"], path: siBosch.path, color: `#${siBosch.hex}` },
  { name: "Hisense", aliases: ["hisense"], color: "#0B5ED7" },
  { name: "Seagate", aliases: ["seagate"], path: siSeagate.path, color: `#${siSeagate.hex}` },
  { name: "Corsair", aliases: ["corsair"], path: siCorsair.path, color: "#111111" },
  { name: "Razer", aliases: ["razer"], path: siRazer.path, color: "#15803D" },
  { name: "SteelSeries", aliases: ["steelseries"], path: siSteelseries.path, color: `#${siSteelseries.hex}` },
  { name: "HyperX", aliases: ["hyperx"], path: siHyperx.path, color: `#${siHyperx.hex}` },
  { name: "Beats", aliases: ["beats"], path: siBeats.path, color: "#111111" },
  { name: "Sennheiser", aliases: ["sennheiser"], path: siSennheiser.path, color: "#111111" },
  { name: "Bose", aliases: ["bose"], path: siBose.path, color: "#111111" },
  { name: "Ubiquiti", aliases: ["ubiquiti", "unifi"], path: siUbiquiti.path, color: `#${siUbiquiti.hex}` },
  // No open-source vector mark — styled wordmark in the official color.
  { name: "Anker", aliases: ["anker"], color: "#00A9CE" },
  { name: "Logitech", aliases: ["logitech", "logi"], color: "#2B2D42", lowercase: true },
  { name: "Canon", aliases: ["canon"], color: "#CC0000" },
  { name: "Philips", aliases: ["philips"], color: "#0B5ED7" },
  { name: "TCL", aliases: ["tcl"], color: "#E30613" },
  { name: "Dyson", aliases: ["dyson"], color: "#7C3AED" },
  { name: "SanDisk", aliases: ["sandisk"], color: "#E50000" },
  { name: "Kingston", aliases: ["kingston"], color: "#E31837" },
  { name: "Oraimo", aliases: ["oraimo"], color: "#6F3A00" },
  { name: "Tecno", aliases: ["tecno"], color: "#0088CE" },
  { name: "Infinix", aliases: ["infinix"], color: "#00A651" },
  { name: "Baseus", aliases: ["baseus"], color: "#111111" },
  { name: "Ugreen", aliases: ["ugreen"], color: "#00A651" },
  { name: "Spigen", aliases: ["spigen"], color: "#111111" },
  { name: "Belkin", aliases: ["belkin"], color: "#00A9CE" },
  { name: "TP-Link", aliases: ["tp-link", "tp link", "tplink"], color: "#00A88E" },
  { name: "D-Link", aliases: ["d-link", "dlink"], color: "#004B87" },
  { name: "Western Digital", aliases: ["western digital", "wd"], color: "#0B5ED7" },
  { name: "Nvidia", aliases: ["nvidia", "geforce", "rtx"], color: "#76B900" },
  { name: "AMD", aliases: ["amd", "radeon", "ryzen"], color: "#ED1C24" },
  { name: "Microsoft", aliases: ["microsoft", "surface", "xbox"], color: "#00A4EF" },
  { name: "Google", aliases: ["google", "pixel", "chromecast", "nest"], color: "#4285F4" },
  { name: "DJI", aliases: ["dji", "mavic", "phantom"], color: "#111111" },
  { name: "Garmin", aliases: ["garmin"], color: "#000000" },
  { name: "Honor", aliases: ["honor"], color: "#00A651" },
  { name: "Oppo", aliases: ["oppo"], color: "#00693E" },
  { name: "Vivo", aliases: ["vivo"], color: "#415FFF" },
  { name: "Motorola", aliases: ["motorola", "moto"], color: "#5C2D91" },
  { name: "Nokia", aliases: ["nokia"], color: "#124191" },
  { name: "Hikvision", aliases: ["hikvision"], color: "#E60012" },
  { name: "Marshall", aliases: ["marshall"], color: "#111111" },
  { name: "Jabra", aliases: ["jabra"], color: "#FF6600" },
  { name: "Amazfit", aliases: ["amazfit"], color: "#00B0A6" },
  { name: "Insta360", aliases: ["insta360"], color: "#111111" },
  { name: "Remax", aliases: ["remax"], color: "#E60012" },
  { name: "Rock", aliases: ["rock space"], color: "#333333" },
  { name: "Nillkin", aliases: ["nillkin"], color: "#00A651" },
  { name: "A4Tech", aliases: ["a4tech", "a4 tech"], color: "#E60012" },
  { name: "Rapoo", aliases: ["rapoo"], color: "#0057B8" },
  { name: "Polaroid", aliases: ["polaroid"], color: "#E4002B" },
  { name: "Braun", aliases: ["braun"], color: "#111111" },
  { name: "Rowenta", aliases: ["rowenta"], color: "#E30613" },
  { name: "Tineco", aliases: ["tineco"], color: "#00A9CE" },
  { name: "Roborock", aliases: ["roborock"], color: "#111111" },
  { name: "Ecovacs", aliases: ["ecovacs"], color: "#00A651" },
  { name: "Instant Pot", aliases: ["instant pot", "instantpot"], color: "#E4002B" },
  { name: "Ninja", aliases: ["ninja kitchen"], color: "#111111" },
  { name: "Zebronics", aliases: ["zebronics"], color: "#E60012" },
  { name: "Noise", aliases: ["noise fit", "noise brand"], color: "#111111" },
  { name: "Fire-Boltt", aliases: ["fire-boltt", "fireboltt"], color: "#E60012" },
  { name: "boAt", aliases: ["boat lifestyle", "boat rockerz"], color: "#E4002B" },
  { name: "Portronics", aliases: ["portronics"], color: "#00A651" },
  { name: "Ambrane", aliases: ["ambrane"], color: "#0057B8" },
]

// House brands — always pinned on the rail in this order; newly detected
// brands from the live catalog are appended after them automatically.
export const CURATED_BRAND_NAMES = [
  "Samsung",
  "Sony",
  "Intel",
  "JBL",
  "Anker",
  "Logitech",
  "Xiaomi",
]

export function brandDefByName(name: string): BrandDef | null {
  return KNOWN_BRANDS.find((b) => b.name.toLowerCase() === name.toLowerCase()) || null
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

// First known brand mentioned as a whole word in name/description.
// Longer aliases win ("hewlett" before "hp" can't collide thanks to
// word boundaries, but multi-word intent still reads naturally).
/** Prettify a CJ supplier program key ("anker-direct Store" -> "Anker Direct Store"). */
export function prettifyProgram(key: string | null | undefined): string {
  const raw = String(key || "").trim()
  if (!raw) return ""
  return raw
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 40)
}

export function detectBrand(
  name: string,
  description: string | null | undefined,
  programKey?: string | null
): BrandDef | null {
  const scan = (hay: string): BrandDef | null => {
    if (!hay.trim()) return null
    const sorted = [...KNOWN_BRANDS].sort(
      (a, b) => Math.max(...b.aliases.map((x) => x.length)) - Math.max(...a.aliases.map((x) => x.length))
    )
    for (const def of sorted) {
      for (const alias of def.aliases) {
        if (new RegExp(`(^|[^a-z0-9])${esc(alias)}([^a-z0-9]|$)`, "i").test(hay)) return def
      }
    }
    return null
  }
  const hit = scan(`${name || ""} ${description || ""}`.toLowerCase())
  if (hit) return hit
  // Second chance: the supplier program name ("Samsung Official Store")
  // maps to a KNOWN brand - the supplier's own name is never exposed
  // (storefront policy), only the recognised brand label is returned.
  return scan(prettifyProgram(programKey).toLowerCase())
}

export interface BrandStock {
  def: BrandDef
  count: number
}

// Every brand present in the given products, most-stocked first.
export function brandsInCatalog<
  T extends { product_name: string; product_description?: string | null; program_key?: string | null }
>(
  products: T[]
): BrandStock[] {
  const map = new Map<string, { def: BrandDef; count: number }>()
  for (const p of products) {
    const def = detectBrand(p.product_name, p.product_description ?? null, p.program_key ?? null)
    if (!def) continue
    const cur = map.get(def.name) || { def, count: 0 }
    cur.count += 1
    map.set(def.name, cur)
  }
  return [...map.values()].sort((a, b) => b.count - a.count)
}
