import { useMemo } from "react"

import { MediaView } from "~/components/media-view"
import { createBrowserAnalysisSessionForOutputs } from "~/modules/analysis/analysis-session"

import type { StoredReport } from "./report-storage"

export function StoredReportView({ report }: { report: StoredReport }) {
  const session = useMemo(
    () =>
      createBrowserAnalysisSessionForOutputs({
        url: report.sourceUrl,
        outputs: report.outputs,
        allowMissingOutputs: false,
      }),
    [report]
  )

  return (
    <MediaView
      data={report.outputs}
      key={report.id}
      url={report.sourceUrl}
      warnings={report.warnings}
      session={session}
      allowLazyTextOutput={false}
    />
  )
}
