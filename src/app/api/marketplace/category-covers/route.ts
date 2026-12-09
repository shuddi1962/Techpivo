import { NextResponse } from "next/server"
import { createPublicClient } from "@/lib/supabase/server"

// GET /api/marketplace/category-covers?slugs=slug1,slug2,...
// ONE batched lookup returning slug -> real product photo URLs (up to 4 per
// slug) for department, subcategory and leaf slugs alike. Replaces the
// per-slug department-images/subcategory-images fan-out (~95 parallel
// requests) that made the mobile category drawer show empty tiles on phones.
export const dynamic = "force-dynamic"
export const revalidate = 0

const MAX_PER_SLUG = 4
/** Slugs per query chunk - keeps each result window tightly scoped so one
 *  busy department can never starve the rest of the requested slugs. */
const CHUNK = 20

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const raw = searchParams.get("slugs") || ""
    const slugs = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 400)
    if (slugs.length === 0) {
      return NextResponse.json({ covers: {} })
    }

    const supabase = createPublicClient()
    const covers: Record<string, string[]> = {}
    const add = (slug: unknown, img: unknown) => {
      if (typeof slug !== "string" || !img || typeof img !== "string") return
      const list = covers[slug] || (covers[slug] = [])
      if (list.length < MAX_PER_SLUG && !list.includes(img)) list.push(img)
    }

    // Each slug can be a department, subcategory or leaf - probe all three
    // columns in small slug chunks so every slug reliably collects up to
    // MAX_PER_SLUG photos (a single wide window used to return only the
    // first slugs' rows and leave later tiles blank).
    for (const col of ["category_slug", "subcategory_slug", "leaf_slug"]) {
      for (let i = 0; i < slugs.length; i += CHUNK) {
        const chunk = slugs
          .slice(i, i + CHUNK)
          .filter((s) => (covers[s] || []).length < MAX_PER_SLUG)
        if (chunk.length === 0) continue
        const { data } = await supabase
          .from("affiliate_products")
          .select(`${col},product_image_url`)
          .eq("is_active", true)
          .in(col, chunk)
          .not("product_image_url", "is", null)
          .neq("product_image_url", "")
          .limit(chunk.length * MAX_PER_SLUG)
        for (const r of data || []) {
          add((r as Record<string, unknown>)[col], r.product_image_url)
        }
      }
      const done = slugs.every((s) => (covers[s] || []).length >= MAX_PER_SLUG)
      if (done) break
    }

    return NextResponse.json(
      { covers },
      { headers: { "cache-control": "public, s-maxage=300, stale-while-revalidate=600" } },
    )
  } catch {
    return NextResponse.json({ covers: {} })
  }
}
