import { useEffect, useSyncExternalStore } from "react"

import { seed } from "~/dev/runtime"
import { useAnalysis } from "~/modules/analysis/use-analysis"

import { loadReports, reportStorageStore } from "./report-storage"
import type { StoredReportsSnapshot } from "./report-storage"

export function useStoredReports({
  recover = false,
  itemId,
}: { recover?: boolean; itemId?: string } = {}): StoredReportsSnapshot {
  const store = seed?.previewStore ?? reportStorageStore
  const { analysisStore, requestTurnstileToken } = useAnalysis()
  useEffect(() => {
    let disposed = false
    async function load() {
      if (!recover || store.getSnapshot() !== reportStorageStore.getSnapshot()) {
        await store.list()
        return
      }
      const reports = await loadReports()
      for (const report of reports) {
        if (disposed) return
        if (report.status === "analyzing" && (!itemId || itemId === report.id)) {
          await analysisStore.recover(report.id, report.sourceUrl, requestTurnstileToken)
        }
      }
    }
    void load()
    return () => {
      disposed = true
    }
  }, [analysisStore, store, recover, itemId, requestTurnstileToken])
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot)
}
