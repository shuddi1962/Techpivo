import { NextResponse } from "next/server"
import { fetchMarketplaceTree } from "@/lib/marketplace-category-db"

export const dynamic = "force-dynamic"

// GET /api/marketplace/categories - the live category tree (admin-editable).
// Public on purpose: it powers the storefront department menu. Short edge
// cache so repeat paints are instant; admin tree edits land within a minute.
export async function GET() {
  try {
    const tree = await fetchMarketplaceTree()
    return NextResponse.json({ tree }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300" } })
  } catch {
    return NextResponse.json({ tree: [] }, { headers: { "Cache-Control": "public, max-age=30, s-maxage=30, stale-while-revalidate=60" } })
  }
}
