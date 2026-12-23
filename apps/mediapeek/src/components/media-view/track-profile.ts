import type { VideoTrackReport } from "~/modules/reports/media-report"

export function profile(track: Pick<VideoTrackReport, "formatProfile" | "formatLevel" | "formatTier">) {
  const { formatProfile, formatLevel, formatTier } = track
  return [formatProfile, formatLevel && "@L" + formatLevel, formatTier && "@" + formatTier].join("")
}
