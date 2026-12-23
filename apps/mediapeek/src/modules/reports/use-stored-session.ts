import { useEffect, useMemo } from "react"

import type { StoredReport } from "./report-storage"
import { createStoredSession } from "./stored-session"

export function useStoredSession(report: Pick<StoredReport, "id" | "sourceUrl" | "analyzedAt"> | undefined) {
  const { id, sourceUrl, analyzedAt } = report ?? {}
  const session = useMemo(
    () =>
      id === undefined || sourceUrl === undefined || analyzedAt === undefined
        ? undefined
        : createStoredSession({ id, sourceUrl, analyzedAt }),
    [id, sourceUrl, analyzedAt]
  )
  useEffect(() => () => session?.cancel(), [session])
  return session
}
