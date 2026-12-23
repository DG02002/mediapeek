import { useState } from "react"

import type { CompareOutputFormat } from "~/modules/compare/compare-search"
import { ComparisonView } from "~/modules/compare/report-compare"

type Encode = {
  width: number
  height: number
  videoRate: number
  profile: string
  audioRate: number
  size: string
  subtitles: string
}
function sample({ width, height, videoRate, profile, audioRate, size, subtitles }: Encode) {
  const hdr = height === 2160
  const filename = `Coast.${height}p.mkv`
  const general = {
    CompleteName: filename,
    Format: "Matroska",
    FileSize_String: size,
    Duration_String: "2 min 14 s",
    OverallBitRate_String: `${(videoRate + audioRate).toLocaleString("en-US")} kb/s`,
  }
  const video = {
    Format: hdr ? "HEVC" : "AVC",
    Format_Profile: profile,
    Width: String(width),
    Height: String(height),
    BitRate_String: `${videoRate.toLocaleString("en-US")} kb/s`,
    FrameRate_String: "23.976 FPS",
    BitDepth: hdr ? "10" : "8",
    ColorPrimaries: hdr ? "BT.2020" : "BT.709",
    TransferCharacteristics: hdr ? "PQ" : "BT.709",
    ...(hdr ? { HDR_Format: "HDR10" } : null),
  }
  const audio = {
    Format: hdr ? "E-AC-3" : "AAC",
    Channels: hdr ? "6" : "2",
    ChannelLayout: hdr ? "L R C LFE Ls Rs" : "L R",
    BitRate_String: `${audioRate} kb/s`,
    SamplingRate_String: "48.0 kHz",
    Language: "English",
  }
  const subtitle = { Format: subtitles, Language: "English", Title: hdr ? "English SDH" : "English" }
  const json = JSON.stringify({
    media: {
      track: [
        { "@type": "General", ...general },
        { "@type": "Video", ...video },
        { "@type": "Audio", ...audio },
        { "@type": "Text", ...subtitle },
      ],
    },
  })
  const text = [
    "General",
    "Complete name    : " + filename,
    "Format           : " + general.Format,
    "File size        : " + general.FileSize_String,
    "Duration         : " + general.Duration_String,
    "Overall bit rate : " + general.OverallBitRate_String,
    "",
    "Video",
    "Format           : " + video.Format,
    "Format profile   : " + video.Format_Profile,
    "Width            : " + video.Width + " pixels",
    "Height           : " + video.Height + " pixels",
    "Bit rate         : " + video.BitRate_String,
    "Frame rate       : " + video.FrameRate_String,
    "Bit depth        : " + video.BitDepth + " bits",
    "Color primaries  : " + video.ColorPrimaries,
    "Transfer         : " + video.TransferCharacteristics,
    ...(video.HDR_Format ? ["HDR format       : " + video.HDR_Format] : []),
    "",
    "Audio",
    "Format           : " + audio.Format,
    "Channels         : " + audio.Channels + " channels",
    "Channel layout   : " + audio.ChannelLayout,
    "Bit rate         : " + audio.BitRate_String,
    "Sampling rate    : " + audio.SamplingRate_String,
    "Language         : " + audio.Language,
    "",
    "Text",
    "Format           : " + subtitle.Format,
    "Language         : " + subtitle.Language,
    "Title            : " + subtitle.Title,
  ].join("\n")
  return { id: filename, filename, sourceUrl: "https://cdn.example.com/" + filename, outputs: { json, text } }
}

const original = sample({
  width: 1920,
  height: 1080,
  videoRate: 5200,
  profile: "High@L4.1",
  audioRate: 192,
  size: "86.1 MiB",
  subtitles: "utf8",
})
const ultra = sample({
  width: 3840,
  height: 2160,
  videoRate: 11_700,
  profile: "Main 10@L5",
  audioRate: 768,
  size: "199 MiB",
  subtitles: "PGS",
})
const reports = [
  original,
  ultra,
  sample({
    width: 1280,
    height: 720,
    videoRate: 2400,
    profile: "Main@L3.1",
    audioRate: 128,
    size: "40.4 MiB",
    subtitles: "utf8",
  }),
]

export default function DemoComparison() {
  const [target, setTarget] = useState(ultra.id)
  const [format, setFormat] = useState<CompareOutputFormat>("text")
  return (
    <ComparisonView
      baseReport={original}
      targetReport={reports.find(({ id }) => id === target)}
      reports={reports}
      format={format}
      detail="full"
      changeTarget={setTarget}
      changeFormat={setFormat}
    />
  )
}
