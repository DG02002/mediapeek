import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from "react"
import type { ReactNode } from "react"

import { triggerCreativeSuccess, triggerError } from "~/lib/haptic"
import { TurnstileTokenDialog } from "~/modules/analysis/turnstile-token-dialog"
import { useTurnstileVerification } from "~/modules/analysis/use-turnstile-verification"

import { createAnalysisQueue } from "./analysis-queue"
import type { AnalysisQueueSnapshot } from "./analysis-queue"
import { createBrowserAnalysisSession } from "./analysis-session"

const seed =
  import.meta.env.DEV && import.meta.env.VITE_DEV_SEED === "1" && typeof window !== "undefined"
    ? await import("~/dev/seed")
    : undefined

const EMPTY_QUEUE_SNAPSHOT: AnalysisQueueSnapshot = { items: [], activeItemId: null }
const getServerQueueSnapshot = () => EMPTY_QUEUE_SNAPSHOT
interface AnalysisQueueContextValue {
  readonly queue: ReturnType<typeof createAnalysisQueue>
  readonly snapshot: AnalysisQueueSnapshot
  readonly requestTurnstileToken: () => Promise<string | null>
}

const AnalysisQueueContext = createContext<AnalysisQueueContextValue | null>(null)
const useAnalysisQueueFeedback = (snapshot: AnalysisQueueSnapshot) => {
  const previousStatuses = useRef(new Map<string, string>())
  useEffect(() => {
    for (const item of snapshot.items) {
      const previousStatus = previousStatuses.current.get(item.id)
      if (item.status === "done" && previousStatus !== "done") {
        triggerCreativeSuccess()
      } else if (item.status === "error" && previousStatus !== "error") {
        triggerError()
      }
      previousStatuses.current.set(item.id, item.status)
    }
  }, [snapshot])
}

export const AnalysisQueueProvider = ({ children }: { readonly children: ReactNode }) => {
  const turnstile = useTurnstileVerification()
  const queue = useMemo(() => seed?.createSeedQueue() ?? createAnalysisQueue(createBrowserAnalysisSession()), [])
  useEffect(() => {
    queue.activate()
    return () => queue.dispose()
  }, [queue])
  const snapshot = useSyncExternalStore(queue.subscribe, queue.getSnapshot, getServerQueueSnapshot)
  const contextValue = useMemo(
    () => ({ queue, snapshot, requestTurnstileToken: turnstile.requestToken }),
    [queue, snapshot, turnstile.requestToken]
  )
  useAnalysisQueueFeedback(snapshot)
  return (
    <AnalysisQueueContext.Provider value={contextValue}>
      {seed && <seed.SeedControls />}
      {children}
      <TurnstileTokenDialog verification={turnstile} />
    </AnalysisQueueContext.Provider>
  )
}

export const useAnalysisQueue = () => {
  const context = useContext(AnalysisQueueContext)
  if (!context) {
    throw new Error("AnalysisQueueProvider is missing.")
  }
  return context
}
