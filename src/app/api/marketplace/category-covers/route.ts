import { NextResponse } from "next/server"
import { createPublicClient } from "@/lib/supabase/server"

// GET /api/marketplace/category-covers?slugs=slug1,slug2,...
// ONE batched lookup returning slug -> real product photo URLs (up to 4 per
// slug) for department, subcategory and leaf slugs alike.
//
// Performance: the old per-slug fan-out (up to 200 tiny queries, pooled 8 at
// a time) starved the Worker and dropped category images. Now the covers are
// derived from a few WIDE product windows (3 queries, ~2,400 rows), and only
// the slugs those windows miss get a per-slug top-up (pooled, capped).
export const dynamic = "force-dynamic"
export const revalidate = 0

const MAX_PER_SLUG = 4
const CONCURRENCY = 8
const WINDOW = 800
const MAX_TOPUP = 80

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
    const wanted = new Set(slugs)
    const add = (slug: string | null, img: string | null) => {
      if (!slug || !wanted.has(slug) || !img) return
      const list = covers[slug] || []
      if (!list.includes(img) && list.length < MAX_PER_SLUG) {
        list.push(img)
        covers[slug] = list
      }
    }

    // ---- 1. three wide windows cover the popular slugs in 3 queries ----
    const windows: Array<{ order: string; ascending: boolean }> = [
      { order: "clicks", ascending: false },
      { order: "created_at", ascending: false },
      { order: "id", ascending: true },
    ]
    for (const w of windows) {
      try {
        const { data } = await supabase
          .from("affiliate_products")
          .select("category_slug,subcategory_slug,leaf_slug,product_image_url")
          .eq("is_active", true)
          .not("product_image_url", "is", null)
          .neq("product_image_url", "")
          .order(w.order, { ascending: w.ascending, nullsFirst: false })
          .limit(WINDOW)
        for (const r of (data || []) as Array<{
          category_slug: string | null
          subcategory_slug: string | null
          leaf_slug: string | null
          product_image_url: string | null
        }>) {
          add(r.category_slug, r.product_image_url)
          add(r.subcategory_slug, r.product_image_url)
          add(r.leaf_slug, r.product_image_url)
        }
      } catch {
        // window is best-effort
      }
    }

    // ---- 2. top up only the slugs the windows missed ----
    const missing = slugs.filter((s) => !covers[s]).slice(0, MAX_TOPUP)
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
        for (const r of (data || []) as Array<{ product_image_url?: unknown }>) {
          const img = typeof r.product_image_url === "string" ? r.product_image_url : ""
          if (img) add(slug, img)
        }
      } catch {
        // leave this slug empty (letter-chip fallback in the UI)
      }
    }
    for (let i = 0; i < missing.length; i += CONCURRENCY) {
      await Promise.all(missing.slice(i, i + CONCURRENCY).map(fetchOne))
    }

    return NextResponse.json(
      { covers },
      { headers: { "cache-control": "public, s-maxage=300, stale-while-revalidate=600" } },
    )
  } catch {
    return NextResponse.json({ covers: {} })
  }
}
