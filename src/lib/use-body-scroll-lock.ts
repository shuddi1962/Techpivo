"use client"

import { useEffect } from "react"

// Locks body scroll while `locked` — for full-screen overlays/drawers on
// mobile. The old pattern (body overflow only) leaked on iOS: a swipe inside
// a short drawer chains to the document and the page shows below/behind it.
// `overscroll-behavior: none` on the body + `overscroll-contain` on the
// drawer's scroller kills the chain; the drawer itself must be pinned
// top-0 bottom-0 (NOT h-full — collapsing URL bars shorten 100%).
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked) return
    const body = document.body
    const prevOverflow = body.style.overflow
    const prevOverscroll = body.style.overscrollBehavior
    body.style.overflow = "hidden"
    body.style.overscrollBehavior = "none"
    return () => {
      body.style.overflow = prevOverflow
      body.style.overscrollBehavior = prevOverscroll
    }
  }, [locked])
}
