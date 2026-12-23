import { hasEstimatedSize } from "~/modules/reports/media-report"
import type { MediaReport } from "~/modules/reports/media-report"

import { AccessibilitySection } from "./accessibility-section"
import { AudioSection } from "./audio-section"
import { ChapterSection } from "./chapter-section"
import { GeneralSection } from "./general-section"
import { LibrarySection } from "./library-section"
import { SubtitleSection } from "./subtitle-section"
import { VideoSection } from "./video-section"

interface MediaReportSectionsProps {
  report: MediaReport
  showOriginalTitles: boolean
  className: string
}

export function MediaReportSections({ report, showOriginalTitles, className }: MediaReportSectionsProps) {
  return (
    <div className={className}>
      <GeneralSection report={report} />
      <VideoSection videoTracks={report.videos} estimatedSize={hasEstimatedSize(report.file)} />
      <AudioSection audioTracks={report.audios} showOriginalTitles={showOriginalTitles} />
      <SubtitleSection textTracks={report.subtitles} showOriginalTitles={showOriginalTitles} />
      <ChapterSection chapters={report.chapters} />
      <AccessibilitySection accessibility={report.accessibility} />
      <LibrarySection library={report.engine} badges={report.badges} />
    </div>
  )
}
