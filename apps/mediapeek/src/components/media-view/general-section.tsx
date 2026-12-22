import { SectionHeading } from "~/components/section-heading"
import type { MediaReport } from "~/modules/reports/media-report"

import { Details } from "./media-detail-item"

export function GeneralSection({ report }: { report: MediaReport }) {
  const { container } = report
  if (!container) return null
  const { format, codecId, compatibleCodecIds, encodedDate, encodedApplication, uniqueId } = container
  return (
    <section>
      <SectionHeading title="Container" />
      <Details
        className="flex flex-wrap rounded-xl bg-muted inset-ring inset-ring-border dark:bg-muted/40 dark:inset-ring-0 p-4 gap-x-8 gap-y-6 text-sm [&>div]:grow [&>div]:basis-full sm:[&>div]:basis-2/5 md:[&>div]:basis-1/5"
        rows={[
          ["Format", format.info ?? format.name, format.profile, format.version && "Version " + format.version],
          ["Codec ID", codecId, compatibleCodecIds],
          ["Encoded Date", encodedDate],
          ["Encoded Application", encodedApplication],
          ["Unique ID", uniqueId],
        ]}
      />
    </section>
  )
}
