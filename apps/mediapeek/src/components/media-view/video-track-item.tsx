import { cleanBitrateString, mapDolbyProfile } from "~/lib/formatters"
import type { VideoTrackReport } from "~/modules/reports/media-report"

import { ArchiveEstimateTooltip } from "./archive-estimate-tooltip"
import { Details } from "./media-detail-item"
import { profile } from "./track-profile"

type Props = { video: VideoTrackReport; estimatedSize: boolean }
export function VideoTrackItem({ video, estimatedSize }: Props) {
  const bitrate = cleanBitrateString(video.bitrate ?? video.overallBitrate)
  const chroma = video.chromaSubsamplingText ?? video.chromaSubsampling
  const position = video.chromaSubsamplingPosition
  const { encodedLibrary, encodedLibraryName, encodedLibraryVersion, scanOrder } = video
  const library = encodedLibraryName
    ? [encodedLibraryName, encodedLibraryVersion]
    : (encodedLibrary?.split(/ - (.*)/, 2) ?? [])
  const scan = scanOrder === "TFF" ? "Top Field First" : scanOrder === "BFF" ? "Bottom Field First" : scanOrder
  return (
    <Details
      className="grid gap-x-8 gap-y-6 border-b pb-6 text-sm last:border-0 last:pb-0 report-sm:grid-cols-2 report-md:grid-cols-4"
      rows={[
        [
          "Codec",
          video.formatInfo ? `${video.formatName ?? ""} (${video.formatInfo})` : video.formatName,
          video.codecId,
          profile(video),
        ],
        [
          "Resolution",
          [video.width, video.height].join(" x "),
          video.displayAspectRatioText ?? video.displayAspectRatio,
        ],
        [
          "Bitrate",
          bitrate && (
            <span className="flex items-center gap-1">
              <span>{bitrate}</span>
              {estimatedSize && <ArchiveEstimateTooltip metric="bitrate" />}
            </span>
          ),
          video.bitrateModeText ?? video.bitrateMode,
          video.bitsPerPixelFrame && "Bits/(Pixel*Frame): " + video.bitsPerPixelFrame,
        ],
        [
          "Frame Rate",
          video.frameRateText ?? video.frameRate ?? "Unknown",
          video.originalFrameRate && "Original: " + video.originalFrameRate,
          video.frameRateModeText ?? video.frameRateMode,
        ],
        [
          "Colorimetry",
          video.colorPrimaries,
          video.matrixCoefficients,
          video.transferCharacteristics && video.transferCharacteristics + " (Transfer)",
        ],
        [
          "High Dynamic Range",
          video.hdrFormat,
          video.hdrProfile && mapDolbyProfile(video.hdrProfile),
          video.hdrCompatibility && "Compatibility: " + video.hdrCompatibility,
        ],
        ["Mastering Display", video.masteringDisplayPrimaries, video.masteringDisplayLuminance],
        [
          "Color",
          video.colorSpace,
          chroma && position && !chroma.includes(position) ? chroma + " (" + position + ")" : chroma,
          video.colorRange,
        ],
        ["Bit Depth", video.bitDepthText ?? (video.bitDepth && video.bitDepth + " bits")],
        ["Scan Type", video.standard, video.scanType, video.scanStoreMethod, scan],
        ["Encoded Library", ...library],
        ["Codec Configuration Box", video.codecConfigurationBox],
      ]}
    />
  )
}
