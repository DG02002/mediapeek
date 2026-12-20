import type { MediaReport } from "~/modules/reports/media-report"

import { Details } from "./media-detail-item"
import { SectionHeading } from "./section-heading"

export function GeneralSection({ report }: { report: MediaReport }) {
  const { container } = report
  if (!container) return null
  const { format, codecId, compatibleCodecIds, encodedDate, encodedApplication, uniqueId } = container
  return (
    <section className="space-y-4">
      <SectionHeading title="Container" className="mb-2" headingClassName="mb-3" />
      <Details
        className="grid gap-x-8 gap-y-6 rounded-lg border p-6 text-sm sm:grid-cols-2 md:grid-cols-4"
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
