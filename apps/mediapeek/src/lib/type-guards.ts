import type { MediaTrackJSON } from "~/types/media"

export const getString = (
  track: Partial<MediaTrackJSON>,
  key: string
): string | undefined => {
  const value = track[key]

  return typeof value === "string" ? value : undefined
}
