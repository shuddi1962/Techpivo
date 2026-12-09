import { NextResponse } from "next/server"
import { createPublicClient } from "@/lib/supabase/server"

// GET /api/marketplace/category-covers?slugs=slug1,slug2,...
// ONE batched lookup returning slug -> real product photo URLs (up to 4 per
// slug) for department, subcategory and leaf slugs alike.
//
// Each slug gets its OWN tiny query (pooled, ~8 at a time) against any of
// the three slug columns — a shared result window can never guarantee every
// slug rows (popular slugs ate the whole limit and later tiles fell back to
// letter chips or repeated the same department photo).
export const dynamic = "force-dynamic"
export const revalidate = 0

const MAX_PER_SLUG = 4
const CONCURRENCY = 8

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const raw = searchParams.get("slugs") || ""
    const slugs = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 200)
    if (slugs.length === 0) {
      return NextResponse.json({ covers: {} })
    }

    const supabase = createPublicClient()
    const covers: Record<string, string[]> = {}

    const fetchOne = async (slug: string) => {
      try {
        const { data } = await supabase
          .from("affiliate_products")
          .select("product_image_url")
          .eq("is_active", true)
          .or(
            `category_slug.eq.${slug},subcategory_slug.eq.${slug},leaf_slug.eq.${slug}`
          )
          .not("product_image_url", "is", null)
          .neq("product_image_url", "")
          .limit(MAX_PER_SLUG)
        const urls: string[] = []
        for (const r of data || []) {
          const img = (r as { product_image_url?: unknown }).product_image_url
          if (typeof img === "string" && img && !urls.includes(img)) urls.push(img)
          if (urls.length >= MAX_PER_SLUG) break
        }
        if (urls.length > 0) covers[slug] = urls
      } catch {
        // leave this slug empty (letter-chip fallback in the UI)
      }
    }

    // Small pool: ~200 tiny queries in parallel batches keeps the route fast
    // without hammering the database.
    for (let i = 0; i < slugs.length; i += CONCURRENCY) {
      await Promise.all(slugs.slice(i, i + CONCURRENCY).map(fetchOne))
    }

    return NextResponse.json(
      { covers },
      { headers: { "cache-control": "public, s-maxage=300, stale-while-revalidate=600" } },
    )
  } catch {
    return NextResponse.json({ covers: {} })
  }
}
