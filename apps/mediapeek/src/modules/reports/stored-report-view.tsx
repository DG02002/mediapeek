import { useEffect, useState } from "react"

import { MediaView } from "~/components/media-view"
import { toast } from "~/components/notifications"
import { createBrowserAnalysisSessionForOutputs } from "~/modules/analysis/analysis-session"
import type { AnalysisSession } from "~/modules/analysis/analysis-session"
import { useAnalysis } from "~/modules/analysis/use-analysis"

import { changeReport, reportStorageStore } from "./report-storage"
import type { StoredReport } from "./report-storage"

export function createStoredSession(report: StoredReport) {
  const base = createBrowserAnalysisSessionForOutputs({ url: report.sourceUrl, outputs: report.outputs })
  const output: AnalysisSession["output"] = async (format, challenge) => {
    const cached =
      reportStorageStore.getSnapshot().reports.find((row) => row.id === report.id)?.outputs[format] ??
      report.outputs[format]
    if (cached !== undefined) return cached
    const value = await base.output(format, challenge)
    try {
      await changeReport(report.id, (current) => {
        if (
          current?.status !== "done" ||
          current.sourceUrl !== report.sourceUrl ||
          current.outputs[format] !== undefined
        ) {
          return
        }
        return { ...current, outputs: { ...current.outputs, [format]: value }, updatedAt: Date.now() }
      })
    } catch {
      toast.error(`Couldn’t save the ${format.toUpperCase()} output in this browser.`)
    }
    return value
  }
  return { ...base, output }
}

export function StoredReportView({ report }: { report: StoredReport }) {
  const { requestTurnstileToken } = useAnalysis()
  const [session] = useState(() => createStoredSession(report))
  useEffect(() => () => session.cancel(), [session])
  return (
    <MediaView
      reportId={report.id}
      timings={report.timings}
      data={report.outputs}
      url={report.sourceUrl}
      warnings={report.warnings}
      session={session}
      requestTurnstileToken={requestTurnstileToken}
    />
  )
}
