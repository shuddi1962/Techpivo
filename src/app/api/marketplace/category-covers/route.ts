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
    // columns; every slug collects up to MAX_PER_SLUG photos.
    for (const col of ["category_slug", "subcategory_slug", "leaf_slug"]) {
      const missing = slugs.filter((s) => (covers[s] || []).length < MAX_PER_SLUG)
      if (missing.length === 0) break
      const { data } = await supabase
        .from("affiliate_products")
        .select(`${col},product_image_url`)
        .eq("is_active", true)
        .in(col, missing)
        .neq("product_image_url", "")
        .limit(800)
      for (const r of data || []) {
        add((r as Record<string, unknown>)[col], r.product_image_url)
      }
    }

    return NextResponse.json({ covers })
  } catch {
    return NextResponse.json({ covers: {} })
  }
}
