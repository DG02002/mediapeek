import { SectionHeading } from "~/components/section-heading"
import type { ChapterReport } from "~/modules/reports/media-report"

export function ChapterSection({ chapters }: { chapters: ReadonlyArray<ChapterReport> }) {
  if (chapters.length === 0) return null
  return (
    <section>
      <SectionHeading title="Chapters" />
      <div data-defer={chapters.length > 24 || undefined} className="grid grid-cols-1 divide-y">
        {chapters.map(({ time, name }) => (
          <div key={time + ":" + name} className="flex items-baseline gap-4 py-3 text-sm">
            <span className="text-muted-foreground w-24 shrink-0 font-mono">{time.split(".")[0]}</span>
            <span className="min-w-0 wrap-anywhere font-medium">{name.replace(/^[a-z]{2}:/, "")}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
