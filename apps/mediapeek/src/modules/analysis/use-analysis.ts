import { createContext, useContext } from "react"

import type { AnalysisProgress } from "./analysis-session"
import type { AnalysisStore, AnalysisStoreSnapshot } from "./analysis-store"

interface AnalysisStoreContextValue {
  readonly analysisStore: AnalysisStore
  readonly snapshot: AnalysisStoreSnapshot
  readonly remoteProgress: ReadonlyMap<string, AnalysisProgress>
  readonly cancel: (id: string) => void
  readonly requestTurnstileToken: () => Promise<string | null>
}

export const AnalysisStoreContext = createContext<AnalysisStoreContextValue | null>(null)

export const useAnalysis = () => {
  const context = useContext(AnalysisStoreContext)
  if (!context) {
    throw new Error("AnalysisProvider is missing.")
  }
  return context
}
