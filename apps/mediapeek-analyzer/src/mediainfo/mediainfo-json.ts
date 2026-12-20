import type { MediaInfoFilenameFields } from "@mediapeek/shared/filename"
export interface MediaInfoTrack extends MediaInfoFilenameFields {
  "@type": string
}
export type JsonMediaInfo =
  | string
  | { media?: { track?: Array<MediaInfoTrack> } }
