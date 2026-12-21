import { VideoTrackItem } from "~/components/media-view/video-track-item"
import { SectionHeading } from "~/components/section-heading"
import type { VideoTrackReport } from "~/modules/reports/media-report"

export function VideoSection({
  videoTracks,
  estimatedSize,
}: {
  videoTracks: ReadonlyArray<VideoTrackReport>
  estimatedSize: boolean
}) {
  if (videoTracks.length === 0) return null
  return (
    <section>
      <SectionHeading title="Video" />
      <div data-defer={videoTracks.length > 24 || undefined} className="grid gap-4">
        {videoTracks.map((video) => (
          <VideoTrackItem key={video.key} video={video} estimatedSize={estimatedSize} />
        ))}
      </div>
    </section>
  )
}
