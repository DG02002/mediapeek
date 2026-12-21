import { useEffect, useMemo, useState, useSyncExternalStore } from "react"
import type { ReactNode } from "react"

import { toast } from "~/components/notifications"
import { seed } from "~/dev/runtime"
import { TurnstileTokenDialog } from "~/modules/analysis/turnstile-token-dialog"
import { useTurnstileVerification } from "~/modules/analysis/use-turnstile-verification"
import { reportStorageStore, listenForReports, sendProgress } from "~/modules/reports/report-storage"

import { createBrowserAnalysisSession } from "./analysis-session"
import type { AnalysisProgress } from "./analysis-session"
import { createAnalysisStore } from "./analysis-store"
import type { AnalysisStoreSnapshot } from "./analysis-store"
import { runReportJob } from "./report-job"
import { AnalysisStoreContext } from "./use-analysis"

const EMPTY_ANALYSIS_SNAPSHOT: AnalysisStoreSnapshot = { items: [], activeItemId: null }
const getServerStoreSnapshot = () => EMPTY_ANALYSIS_SNAPSHOT
export const AnalysisProvider = ({ children }: { readonly children: ReactNode }) => {
  const turnstile = useTurnstileVerification()
  const analysisStore = useMemo(
    () =>
      seed?.createSeedStore(runReportJob) ??
      createAnalysisStore(createBrowserAnalysisSession(), undefined, [], runReportJob),
    []
  )
  const [remoteProgress, setRemoteProgress] = useState(new Map<string, AnalysisProgress>())
  useEffect(() => {
    const stop = listenForReports((event) => {
      if (event.type === "deleted") {
        const active = analysisStore.getSnapshot().activeItemId
        if (active && (event.id === "*" || active === event.id)) analysisStore.remove(active)
      }
      setRemoteProgress((previous) => {
        const next = new Map(previous)
        if (event.type === "progress") next.set(event.id, event.progress)
        else if (event.id === "*") next.clear()
        else next.delete(event.id)
        return next
      })
    })
    const unsubscribe = analysisStore.subscribe(() => {
      const current = analysisStore.getSnapshot()
      const active = current.items.find((item) => item.id === current.activeItemId)
      if (active?.progress) sendProgress(active.id, active.progress)
    })
    analysisStore.activate()
    return () => {
      stop()
      unsubscribe()
      analysisStore.dispose()
    }
  }, [analysisStore])
  const snapshot = useSyncExternalStore(analysisStore.subscribe, analysisStore.getSnapshot, getServerStoreSnapshot)
  const contextValue = useMemo(
    () => ({
      analysisStore,
      snapshot,
      remoteProgress,
      cancel: (id: string) => {
        analysisStore.remove(id)
        if (reportStorageStore.getSnapshot().reports.some((row) => row.id === id && row.status === "done")) return
        void reportStorageStore.delete(id).catch(() => toast.error("Could not remove the cancelled analysis."))
      },
      requestTurnstileToken: turnstile.requestToken,
    }),
    [analysisStore, snapshot, remoteProgress, turnstile.requestToken]
  )
  return (
    <AnalysisStoreContext.Provider value={contextValue}>
      {children}
      <TurnstileTokenDialog verification={turnstile} />
    </AnalysisStoreContext.Provider>
  )
}
