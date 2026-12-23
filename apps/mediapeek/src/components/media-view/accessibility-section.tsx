import { SectionHeading } from "~/components/section-heading"
import type { MediaReport } from "~/modules/reports/media-report"

import { MediaIcon } from "./media-icon"

export function AccessibilitySection({ accessibility }: { accessibility: MediaReport["accessibility"] }) {
  const { sdh: hasSDH, closedCaptions: hasCC, audioDescription: hasAD } = accessibility
  if (!hasSDH && !hasCC && !hasAD) return null
  return (
    <section aria-label="Accessibility">
      <SectionHeading title="Accessibility" />
      <div className="grid gap-3 report-sm:gap-6 report-md:grid-cols-2">
        {hasSDH && (
          <div className="flex flex-col items-start gap-2 report-sm:flex-row report-sm:gap-4">
            <div className="flex w-20 shrink-0 items-center report-md:justify-center">
              <MediaIcon name="sdh" className="h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-foreground/85 text-sm font-medium">SDH Subtitles</h3>
              <p className="text-muted-foreground text-xs leading-relaxed">
                Subtitles for the Deaf and Hard-of-Hearing (SDH) refer to subtitles that include non-dialogue audio
                cues, similar to closed captions, but encoded as subtitle tracks.
              </p>
            </div>
          </div>
        )}
        {hasCC && (
          <div className="flex flex-col items-start gap-2 report-sm:flex-row report-sm:gap-4">
            <div className="flex w-20 shrink-0 items-center report-md:justify-center">
              <MediaIcon name="cc" className="h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-foreground/85 text-sm font-medium">Closed Captions</h3>
              <p className="text-muted-foreground text-xs leading-relaxed">
                Closed captions (CC) refer to subtitles in the available language with the addition of relevant
                non-dialogue information.
              </p>
            </div>
          </div>
        )}
        {hasAD && (
          <div className="flex flex-col items-start gap-2 report-sm:flex-row report-sm:gap-4">
            <div className="flex w-20 shrink-0 items-center report-md:justify-center">
              <MediaIcon name="ad" className="h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-foreground/85 text-sm font-medium">Audio Descriptions</h3>
              <p className="text-muted-foreground text-xs leading-relaxed">
                Audio descriptions (AD) refer to a narration track describing what is happening on screen, to provide
                context for those who are blind or have low vision.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
