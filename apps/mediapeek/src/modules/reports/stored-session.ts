import { toast } from "~/components/notifications"
import { createBrowserAnalysisSessionForOutputs } from "~/modules/analysis/analysis-session"
import type { AnalysisSession } from "~/modules/analysis/analysis-session"

import { changeReport, reportStorageStore } from "./report-storage"
import type { StoredReport } from "./report-storage"

export type StoredSession = Pick<AnalysisSession, "output" | "cancel">

export function createStoredSession({
  id,
  sourceUrl,
  analyzedAt,
}: Pick<StoredReport, "id" | "sourceUrl" | "analyzedAt">): StoredSession {
  const session = createBrowserAnalysisSessionForOutputs({ url: sourceUrl, outputs: {} })
  const matches = (row: StoredReport | undefined) =>
    row?.status === "done" && row.id === id && row.sourceUrl === sourceUrl && row.analyzedAt === analyzedAt
  return {
    cancel: () => session.cancel(),
    async output(format, challenge) {
      const cached = reportStorageStore.getSnapshot().reports.find(matches)?.outputs[format]
      if (cached !== undefined) return cached
      const value = await session.output(format, challenge)
      try {
        await changeReport(id, (current) => {
          if (!current || !matches(current) || current.outputs[format] !== undefined) return
          return { ...current, outputs: { ...current.outputs, [format]: value }, updatedAt: Date.now() }
        })
      } catch {
        toast.error(`Couldn’t save the ${format.toUpperCase()} output in this browser.`)
      }
      return value
    },
  }
}
