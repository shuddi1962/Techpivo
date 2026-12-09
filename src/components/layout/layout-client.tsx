"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { TopBar } from "@/components/layout/TopBar"
import { Header } from "@/components/layout/Header"
import { MainNav } from "@/components/layout/MainNav"
import { Footer } from "@/components/layout/Footer"
import { useIsMarketplaceHost } from "@/components/layout/store-gate"

export function LayoutClient({
  children,
  categories,
  socialUrls,
  recentPosts,
  isStorefront: isStorefrontProp,
}: {
  children: React.ReactNode
  categories: any[]
  socialUrls: Record<string, string>
  recentPosts: any[]
  /** Server-detected shop-subdomain flag (authoritative at SSR). */
  isStorefront?: boolean
}) {
  const pathname = usePathname()
  // The shop subdomain serves the market at its URL root via a server
  // rewrite, so pathname alone can't tell "store" from "main site" - also
  // check the browser hostname (self-corrects right after hydration).
  const isMarketHost = useIsMarketplaceHost()
  const isAdmin = pathname?.startsWith("/admin")
  const isHome = pathname === "/"
  const isStandaloneStore =
    isStorefrontProp ||
    isMarketHost ||
    pathname === "/marketplace" ||
    (pathname?.startsWith("/marketplace/") ?? false)
  const noLayout = isAdmin || isHome || isStandaloneStore || pathname === "/login" || pathname === "/signup" || pathname?.startsWith("/auth/")
  const isAccount = pathname === "/account" || pathname?.startsWith("/account/")

  if (noLayout) {
    return (
      <>
        {children}
        {/* The marketplace storefront runs its own (single, controlled)
            back-to-top button inside MarketplaceHeader — the shared one
            used to stack on top of it and cover inputs and modals. */}
        {!isStandaloneStore && <BackToTop />}
      </>
    )
  }

  return (
    <>
      <TopBar socialUrls={socialUrls} />
      <Header socialUrls={socialUrls} />
      <MainNav categories={categories} />
      <main>{children}</main>
      {!isAccount && <Footer categories={categories} recentPosts={recentPosts} socialUrls={socialUrls} />}
      <BackToTop />
    </>
  )
}

function BackToTop() {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const fn = () => setVisible(window.scrollY > 400)
    window.addEventListener("scroll", fn)
    return () => window.removeEventListener("scroll", fn)
  }, [])
  if (!visible) return null
  return (
    <button
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className="back-to-top"
      aria-label="Back to top"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m18 15-6-6-6 6"/></svg>
    </button>
  )
}
