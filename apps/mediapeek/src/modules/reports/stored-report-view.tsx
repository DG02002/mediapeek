import { useEffect, useMemo } from "react"

import { MediaView } from "~/components/media-view"
import { toast } from "~/components/notifications"
import { useAnalysis } from "~/modules/analysis/use-analysis"

import type { StoredReport } from "./report-storage"
import { createStoredSession } from "./stored-session"

export function StoredReportView({ report }: { report: StoredReport }) {
  const { analysisStore, snapshot, requestTurnstileToken } = useAnalysis()
  const refreshing = snapshot.items.find((item) => item.id === report.id && item.status === "analyzing")
  function reanalyze() {
    const result = analysisStore.retry(report.id, undefined, requestTurnstileToken, report.sourceUrl, "refresh")
    if (result.kind === "error") toast.error(result.message)
  }
  const { id, sourceUrl, analyzedAt } = report
  const session = useMemo(() => createStoredSession({ id, sourceUrl, analyzedAt }), [id, sourceUrl, analyzedAt])
  useEffect(() => () => session.cancel(), [session])
  return (
    <MediaView
      reportId={report.id}
      refreshing={refreshing}
      onReanalyze={reanalyze}
      timings={report.timings}
      data={report.outputs}
      url={report.sourceUrl}
      warnings={report.warnings}
      session={session}
      requestTurnstileToken={requestTurnstileToken}
    />
  )
}
