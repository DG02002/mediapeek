import { cleanBitrateString, cleanMetadataString } from "~/lib/formatters"
import type { AudioTrackReport } from "~/modules/reports/media-report"

import { Details } from "./media-detail-item"
import { profile } from "./track-profile"

export function AudioTechDetails({ track }: { track: AudioTrackReport }) {
  const delay = [track.delay, track.sourceDelay].find((value) => value && value !== "0" && value !== "0.000")
  return (
    <Details
      className="grid grid-cols-2 gap-x-2 gap-y-3 report-md:grid-cols-4 report-md:gap-4"
      rows={[
        ["Format", track.formatText ?? track.formatCommercial ?? track.formatName],
        ["Format Settings", [track.formatEndianness, track.formatSign].filter(Boolean).join(" / ")],
        ["Format Profile", profile(track)],
        ["Format Mode", track.formatMode],
        [
          "Bitrate",
          cleanBitrateString(track.bitrate ?? track.maximumBitrate ?? ""),
          track.bitrateModeText ?? track.bitrateMode,
        ],
        ["Sample Rate", track.samplingRateText ?? (track.samplingRate && track.samplingRate + " Hz")],
        ["Bit Depth", track.bitDepthText ?? (track.bitDepth && track.bitDepth + "-bit")],
        ["Delay", delay && delay + "ms", delay && delay !== track.delay && track.sourceDelaySource],
        ["Dialogue Intelligence", track.dialogueNormalization],
        ["Compression", track.compressionModeText ?? cleanMetadataString(track.compressionMode)],
        ["Encoded Library", track.encodedLibraryText ?? track.encodedLibrary],
        ["Service Kind", track.serviceKindText ?? track.serviceKind],
        ["Codec Configuration Box", track.codecConfigurationBox],
      ]}
    />
  )
}
