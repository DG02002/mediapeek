import { SectionHeading } from "~/components/section-heading"
import type { SubtitleTrackReport } from "~/modules/reports/media-report"

import { SubtitleTrackRow } from "./subtitle-track-row"

export function SubtitleSection({
  textTracks,
  showOriginalTitles,
}: {
  textTracks: ReadonlyArray<SubtitleTrackReport>
  showOriginalTitles: boolean
}) {
  if (textTracks.length === 0) return null
  const digits = textTracks.reduce((max, track) => Math.max(max, track.order?.length ?? 0), 0)
  return (
    <section>
      <SectionHeading title="Subtitles" />
      <div
        style={{ "--track-number-width": `${digits}ch` }}
        data-defer={textTracks.length > 24 || undefined}
        className="grid grid-cols-1 gap-3 report-sm:grid-cols-2 report-lg:grid-cols-3"
      >
        {textTracks.map((text) => (
          <SubtitleTrackRow key={text.key} track={text} showOriginalTitles={showOriginalTitles} />
        ))}
      </div>
    </section>
  )
}
