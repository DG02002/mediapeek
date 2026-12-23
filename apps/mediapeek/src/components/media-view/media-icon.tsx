import { createContext, use } from "react"

import { cn } from "~/lib/utils"

const BADGE_ASPECT_RATIOS = new Map<string, number>(
  Object.entries({
    "3d": 62 / 34,
    "4k": 26 / 15,
    aac: 167.2 / 53,
    ad: 26 / 15,
    "apple-digital-master": 78 / 19.08,
    av1: 278 / 155,
    cc: 26 / 15,
    "dolby-atmos": 52 / 22,
    "dolby-audio": 52 / 21.7,
    "dolby-vision": 52 / 22,
    dolby: 24 / 17,
    "dts-hd-ma": 310.4 / 92.7,
    "dts-x": 139 / 40.8,
    dts: 24 / 9.76,
    hd: 26 / 15,
    hdr: 34 / 15,
    "hdr10-plus": 54 / 15,
    "hi-res-lossless": 63 / 17,
    "imax-enhanced": 191.2 / 66.7,
    imax: 489.22 / 94.727,
    immersive: 62 / 34,
    lossless: 64 / 16.48,
    mediainfo: 26 / 15,
    sd: 26 / 15,
    sdh: 32 / 15,
    spatial: 1744 / 810,
  })
)

export const ExportBadgeTheme = createContext<"light" | "dark" | null>(null)

export const MediaIcon = ({ name, className }: { name: string; className?: string }) => {
  const aspectRatio = BADGE_ASPECT_RATIOS.get(name) ?? 26 / 15
  const theme = use(ExportBadgeTheme)
  const label = `${name.replaceAll("-", " ")} badge`
  if (theme) {
    return (
      <img
        src={`/badges/${name}.svg`}
        alt={label}
        className={cn("aspect-(--ratio) shrink-0 object-contain", theme === "dark" && "invert", className)}
        style={{ "--ratio": String(aspectRatio) }}
      />
    )
  }
  return (
    <div
      className={cn("bg-foreground inline-block aspect-(--ratio) media-badge", className)}
      role="img"
      aria-label={label}
      style={{ "--badge": `url(/badges/${name}.svg)`, "--ratio": String(aspectRatio) }}
    />
  )
}
