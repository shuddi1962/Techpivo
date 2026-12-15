"use client"

import { useState, type ComponentProps, type HTMLAttributes } from "react"
import { cn } from "@/lib/utils"
import { BannerSlider } from "./banner-slider"

type SliderProps = Omit<ComponentProps<typeof BannerSlider>, "onImageAspect" | "className">

/**
 * Banner box that adopts each banner's own proportions: the image is shown
 * exactly as designed - never cropped, never letterboxed with white space.
 * Until the image reports its natural ratio the admin-recommended ratio is
 * used as the pre-load placeholder (no layout jolt).
 */
export function FitBanner({
  fallbackRatio = 2.5,
  className,
  alt,
  slides,
  transition,
  durationMs,
  easingCss,
  autoplay,
  intervalSec,
  showArrows,
  showDots,
  showProgress,
  showThumbs,
  fill,
  objectFit,
  ...divProps
}: SliderProps & { fallbackRatio?: number; className?: string } & HTMLAttributes<HTMLDivElement>) {
  const [ratio, setRatio] = useState<number | null>(null)
  const safe = ratio && Number.isFinite(ratio) && ratio > 0.2 && ratio < 8 ? ratio : fallbackRatio
  return (
    <div
      {...divProps}
      className={cn("relative w-full overflow-hidden rounded-lg bg-[#F1F5F9]", className)}
      style={{ aspectRatio: String(safe) }}
    >
      <BannerSlider
        slides={slides}
        alt={alt}
        transition={transition}
        durationMs={durationMs}
        easingCss={easingCss}
        autoplay={autoplay}
        intervalSec={intervalSec}
        showArrows={showArrows}
        showDots={showDots}
        showProgress={showProgress}
        showThumbs={showThumbs}
        fill={fill}
        objectFit={objectFit}
        onImageAspect={setRatio}
      />
    </div>
  )
}
