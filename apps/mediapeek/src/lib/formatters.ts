import { getString } from "~/lib/type-guards"
import type { MediaTrackJSON } from "~/types/media"

const COMMON_AUDIO_TERMS_TO_REMOVE = [
  "Hi-Res Lossless",
  "Hi-Res",
  "Lossless",
  "16-bit",
  "24-bit",
  "32-bit",
  "VBR",
  "CBR",
  "Original Mix",
  "DI", // Digital Intermediate
  "BD", // Blu-Ray Disc
]

const COMMON_SUBTITLE_TERMS_TO_REMOVE = [
  "ASS",
  "SSA",
  "PGS",
  "SRT",
  "SUBRIP",
  "VOBSUB",
  "DVD-SUB",
  "DVB-SUB",
  "HDMV PGS",
  "Sub",
  "Subs",
  "Subtitle",
  "Subtitles",
]

const METADATA_FIELDS_TO_CHECK = [
  "Format",
  "Format_Info",
  "Format_Commercial",
  "Format_Commercial_IfAny",
  "Format_String",
  "Format_AdditionalFeatures",
  "BitRate_String",
  "SamplingRate_String",
  "Channels_String",
  "ChannelPositions_String2",
  "Channel(s)_String",
  "Channels",
  "CodecID",
  "CodecID_Info",
]

interface FormatRule {
  check: (format: string, commercial: string, codec: string) => boolean
  remove: Array<string>
}

const AUDIO_FORMAT_RULES: Array<FormatRule> = [
  {
    check: (f, c, _) =>
      f.includes("E-AC-3") || f.includes("EC-3") || c.includes("DIGITAL PLUS"),
    remove: ["DDP", "Dolby Digital Plus", "E-AC-3", "DD+", "DD Plus"],
  },
  {
    check: (f, c, _) =>
      f.includes("MLP FBA") || f.includes("TRUEHD") || c.includes("TRUEHD"),
    remove: ["TrueHD", "Dolby TrueHD", "Atmos", "Dolby Atmos"],
  },
  {
    check: (f, _, codec) => f.includes("DTS") || codec.includes("DTS"),
    remove: [
      "DTS-HD MA",
      "DTS-HD Master Audio",
      "DTS-HD",
      "DTS:X",
      "DTS",
      "Master Audio",
      "MA",
      "HRA",
      "ES",
    ],
  },
  {
    check: (f, _, codec) => f === "AC-3" || codec === "AC-3",
    remove: ["AC-3", "DD", "Dolby Digital"],
  },
  {
    check: (f) => f.includes("AAC"),
    remove: ["AAC", "HE-AAC", "LC-AAC"],
  },
  {
    check: (f) => f.includes("FLAC"),
    remove: ["FLAC"],
  },
]

export const cleanMetadataString = (
  s: string | undefined | null
): string | undefined => {
  if (!s) {
    return undefined
  }

  const trimmed = s.trim()

  return trimmed === "" ? undefined : trimmed
}

export const getFirstDefinedFormat = (
  ...formats: ReadonlyArray<string | undefined>
): string | undefined => {
  for (const format of formats) {
    const selectedFormat = format ?? undefined

    if (selectedFormat !== undefined) {
      return selectedFormat
    }
  }

  return undefined
}

export const cleanBitrateString = (s: string | undefined): string => {
  if (!s) {
    return ""
  }

  return s.replaceAll(/(\d)\s+(?=\d)/g, "$1")
}

const removeKeywords = (text: string, keywords: Array<string>): string => {
  if (!keywords.length) {
    return text
  }

  let processed = text

  const sorted = keywords.toSorted((a, b) => b.length - a.length)

  for (const word of sorted) {
    if (!word || word.length < 2) {
      continue
    }

    const escaped = word.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

    const regex = new RegExp(
      `(^|[^A-Za-z0-9])${escaped}(?=$|[^A-Za-z0-9])`,
      "gi"
    )

    processed = processed.replaceAll(regex, "$1")
  }

  return processed
}

const getAudioTrackKeywords = (track: Partial<MediaTrackJSON>) => {
  const keywords: Array<string> = [...COMMON_AUDIO_TERMS_TO_REMOVE]

  for (const field of METADATA_FIELDS_TO_CHECK) {
    const value = track[field]

    if (typeof value === "string") {
      keywords.push(value)
    }

    if (typeof value === "number") {
      keywords.push(String(value))
    }
  }

  const format = (getString(track, "Format") ?? "").toUpperCase()
  const formatCom = (getString(track, "Format_Commercial") ?? "").toUpperCase()
  const codecId = (getString(track, "CodecID") ?? "").toUpperCase()

  for (const rule of AUDIO_FORMAT_RULES) {
    if (rule.check(format, formatCom, codecId)) {
      keywords.push(...rule.remove)
    }
  }

  return keywords
}

const getSubtitleTrackKeywords = (track: Partial<MediaTrackJSON>) => {
  const keywords: Array<string> = [...COMMON_SUBTITLE_TERMS_TO_REMOVE]

  for (const field of METADATA_FIELDS_TO_CHECK) {
    const value = track[field]

    if (typeof value === "string") {
      keywords.push(value)
    }
  }

  return keywords
}

const cleanWrappers = (text: string): string => {
  let current = text
  let prev = ""

  while (prev !== current) {
    prev = current
    current = current
      .replaceAll(/\[\s*\]/g, "")
      .replaceAll(/\(\s*\)/g, "")
      .replaceAll(/\{\s*\}/g, "")
      .replaceAll(/\[\s*[-|]\s*\]/g, "")
      .replaceAll(/\(\s*[-|]\s*\)/g, "")
      .trim()
  }

  return current
}

const cleanAudioTechSpecs = (
  text: string,
  keywordsRemoved: Array<string>
): string => {
  let processed = text

  processed = processed.replaceAll(/\b(Surround\s+\d+(\.\d+)?|Stereo)\b/gi, "")

  if (keywordsRemoved.includes("DTS")) {
    processed = processed.replaceAll(/\bDTS:HD\b/gi, "")
    processed = processed.replaceAll(/:HD\b/gi, "")
  }

  processed = processed.replaceAll(
    /(@\s*)?\b\d+(\.\d+)?\s*(kb\/s|kbps|mb\/s|mbps)\b/gi,
    ""
  )
  processed = processed.replaceAll(/\s+@\s+/g, " ")
  processed = processed.replaceAll(/\s+@$/g, "")

  processed = processed.replaceAll(
    /\b\d+(\.\d+)?\s*(-)?\s*(ch|channel|channels|track|mix)\b/gi,
    ""
  )
  processed = processed.replaceAll(/\b\d+\.\d+\b/g, "")

  processed = processed.replaceAll(/\b\d+(\.\d+)?\s*kHz\b/gi, "")

  return processed
}

const polishTitle = (text: string): string => {
  let processed = text

  processed = processed
    .replaceAll(/\bwith\b/gi, "")
    .replaceAll(/\bat\b/gi, "")
    .replaceAll(/\s+-\s+/g, " ")

  processed = processed.replaceAll(/\s+/g, " ").trim()

  processed = processed.replace(/^[\s,.\-.;:@]+/, "")
  processed = processed.replace(/[\s,.\-.;:@]+$/, "")

  return processed
}

const cleanTrackTitle = (
  title: string | undefined,
  langName: string | undefined
): string | null | undefined => {
  if (!title || !langName) {
    return null
  }

  let displayTitle = title
  const namesToRemove = [langName]

  if (langName.includes("(")) {
    namesToRemove.push(langName.split("(")[0].trim())
  }

  displayTitle = removeKeywords(displayTitle, namesToRemove.filter(Boolean))

  displayTitle = displayTitle.replaceAll(
    /(\[|\()?\s*\bForced\b\s*(\]|\))?/gi,
    ""
  )

  displayTitle = displayTitle.trim()

  return cleanMetadataString(displayTitle)
}

export const cleanAudioTrackTitle = (
  title: string | undefined | null,
  track: Partial<MediaTrackJSON>,
  langName?: string
): string | null | undefined => {
  if (!title) {
    return null
  }

  let processingTitle = title

  if (langName) {
    const cleaned = cleanTrackTitle(processingTitle, langName)

    if (cleaned === null || cleaned === undefined) {
      return null
    }

    processingTitle = cleaned
  }

  const keywordsToRemove = getAudioTrackKeywords(track)

  processingTitle = removeKeywords(processingTitle, keywordsToRemove)

  processingTitle = cleanAudioTechSpecs(processingTitle, keywordsToRemove)

  processingTitle = cleanWrappers(processingTitle)
  processingTitle = polishTitle(processingTitle)

  if (processingTitle.toLowerCase() === "mix") {
    return null
  }

  if (processingTitle.length < 2) {
    return null
  }

  return processingTitle
}

export const cleanSubtitleTrackTitle = (
  title: string | undefined | null,
  track: Partial<MediaTrackJSON>,
  langName?: string
): string | null | undefined => {
  if (!title) {
    return null
  }

  let processingTitle = title

  if (langName) {
    const cleaned = cleanTrackTitle(processingTitle, langName)

    if (cleaned === null || cleaned === undefined) {
      return null
    }

    processingTitle = cleaned
  }

  const keywordsToRemove = getSubtitleTrackKeywords(track)

  processingTitle = removeKeywords(processingTitle, keywordsToRemove)

  processingTitle = cleanWrappers(processingTitle)
  processingTitle = polishTitle(processingTitle)

  if (processingTitle.length < 2) {
    return null
  }

  return processingTitle
}

export const mapDolbyProfile = (profile?: string) => {
  if (!profile) {
    return ""
  }

  if (profile.includes("dvhe.08")) {
    return "Profile 8.1"
  }

  if (profile.includes("dvhe.05")) {
    return "Profile 5"
  }

  if (profile.includes("dvhe.07")) {
    return "Profile 7"
  }

  return profile
}

export const formatAudioChannels = (
  channels?: number | string,
  positions?: string
): string => {
  const count = Number(channels)

  if (!channels || Number.isNaN(count)) {
    return ""
  }

  const cleanPositions = (positions ?? "").toUpperCase()
  const lfeCount = (cleanPositions.match(/\bLFE\d*\b/g) ?? []).length

  const heightRegex =
    /\b(TFL|TFR|TBL|TBR|TSL|TSR|THL|THR|TFC|TBC|VHL|VHR|TC|TCS)\b/g

  const heightCount = (cleanPositions.match(heightRegex) ?? []).length

  const mainCount = count - lfeCount - heightCount

  let layout = `${String(mainCount)}.${String(lfeCount)}`

  if (heightCount > 0) {
    layout += `.${String(heightCount)}` // e.g., 5.1.4
  }

  switch (layout) {
    case "1.0":
      return "Mono"
    case "2.0":
      return "Stereo"
    default:
      return `${layout} Channels`
  }
}
