"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { marketImage } from "@/lib/marketplace-images"

interface HeroShot { id: string; name: string; url: string }

/** Auto-rotates through this category's own product photos so every visit
 *  shows a different cover image and no category page ever looks static. */
export function RotatingHeroShots({ shots }: { shots: HeroShot[] }) {
  const [idx, setIdx] = useState(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (shots.length <= 1) return
    timerRef.current = setInterval(() => setIdx((i) => (i + 1) % shots.length), 4000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [shots])

  return (
    <div className="flex shrink-0 gap-2 overflow-x-auto snap-x pb-1" aria-hidden={false}>
      {shots.map((p, i) => (
        <Link
          key={p.id}
          href={`/marketplace/product/${p.id}`}
          title={p.name}
          aria-label={`View ${p.name}`}
          className="block shrink-0 h-20 w-20 overflow-hidden rounded-xl border border-white/20 bg-white/5 snap-start transition-transform hover:scale-105 sm:h-24 sm:w-24"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={marketImage(p.url)} alt="" loading="lazy" decoding="async" className={`h-full w-full object-cover ${i === idx ? "opacity-100" : "opacity-70"}`} />
        </Link>
      ))}
    </div>
  )
}
