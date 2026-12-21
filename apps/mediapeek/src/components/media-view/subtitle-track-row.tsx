import { getFirstDefinedFormat } from "~/lib/formatters"
import type { SubtitleTrackReport } from "~/modules/reports/media-report"

import { TrackBadges } from "./track-badges"
import { TrackPanel } from "./track-panel"
import { TrackTitle } from "./track-title"

interface SubtitleTrackRowProps {
  track: SubtitleTrackReport
  showOriginalTitles: boolean
}

export function SubtitleTrackRow({ track, showOriginalTitles }: SubtitleTrackRowProps) {
  const langName = track.language
  const rawTitle = track.title
  const displayTitle = showOriginalTitles ? rawTitle : track.displayTitle
  const isForcedTitle = rawTitle?.toLowerCase() === `${langName} (Forced)`.toLowerCase()
  const showTitle =
    displayTitle &&
    displayTitle.length > 0 &&
    displayTitle.toLowerCase() !== langName.toLowerCase() &&
    !(isForcedTitle && track.isForced)
  const displayFormat = getFirstDefinedFormat(
    track.codecInfo || undefined,
    track.formatInfo || undefined,
    track.formatName || undefined,
    track.codecId || undefined
  )
  return (
    <TrackPanel compact number={track.order}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 wrap-anywhere">
        <span className="text-sm font-medium">{langName}</span>
        <TrackTitle
          number={track.order}
          title={showTitle ? displayTitle : undefined}
          className="text-muted-foreground text-xs"
        />
        <span className="text-muted-foreground text-xs">{displayFormat}</span>
      </div>
      <div className="flex flex-wrap justify-end gap-1.5 empty:hidden">
        <TrackBadges compact isDefault={track.isDefault} isForced={track.isForced} />
      </div>
    </TrackPanel>
  )
}
