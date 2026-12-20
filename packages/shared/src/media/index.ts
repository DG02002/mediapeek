export interface MediaTrackMetadata {
  Title?: string
  Format?: string
  Format_Commercial_IfAny?: string
  Format_AdditionalFeatures?: string
  CodecID?: string
  Width?: string | number
  DisplayAspectRatio?: string | number
  HDR_Format?: string
  HDR_Format_Compatibility?: string
  File_Name?: string
  CompleteName?: string
  ServiceKind?: string
  SamplingRate?: string | number
  BitDepth?: string | number
  Compression_Mode?: string
}

export const MEDIA_CONSTANTS = {
  BADGES: {
    RESOLUTION_4K: "4k",
    RESOLUTION_HD: "hd",
    RESOLUTION_SD: "sd",
    IMAX: "imax",
    HDR10_PLUS: "hdr10-plus",
    HDR: "hdr",
    DOLBY_VISION: "dolby-vision",
    AV1: "av1",
    DOLBY_ATMOS: "dolby-atmos",
    DOLBY_AUDIO: "dolby-audio",
    DTS_X: "dts-x",
    DTS: "dts",
    HI_RES_LOSSLESS: "hi-res-lossless",
    LOSSLESS: "lossless",
    CC: "cc",
    SDH: "sdh",
    AD: "ad",
  },
  TOKENS: {
    IMAX: "IMAX",
    HDR10_PLUS: "HDR10+",
    ATMOS: "atmos",
    XLL: "XLL",
    DTS: "dts",
    DOLBY: "dolby",
    AC3: "ac-3",
    EAC3: "e-ac-3",
  },
} as const
