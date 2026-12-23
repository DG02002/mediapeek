import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"
import { useEffect, useState } from "react"

import type { StoredReport } from "~/modules/reports/report-storage"
import { createStoredSession } from "~/modules/reports/stored-session"

type SavedFile = Pick<StoredReport, "id" | "sourceUrl" | "analyzedAt" | "outputs">

export function useMissingOutput<T extends SavedFile>(
  files: ReadonlyArray<T | undefined>,
  format: AnalysisOutputId,
  requestTurnstileToken?: () => Promise<string | null>
) {
  const [loaded, setLoaded] = useState<ReadonlyMap<string, string>>(new Map())
  const [failure, setFailure] = useState<{ key: string; message: string }>()
  const keyOf = (file: SavedFile) => JSON.stringify([file.id, file.analyzedAt, format])
  const complete = files.map((file) => {
    const value = file && loaded.get(keyOf(file))
    if (!file || value === undefined || file.outputs[format] !== undefined) return file
    return { ...file, outputs: { ...file.outputs, [format]: value } }
  })
  const missing = complete.find((file) => file && file.outputs[format] === undefined)
  const key = missing && keyOf(missing)
  const error = failure && failure.key === key ? failure.message : undefined
  const { id, sourceUrl, analyzedAt } = missing ?? {}
  useEffect(() => {
    if (!key || !id || !sourceUrl || analyzedAt === undefined || error !== undefined) return
    const lifetime = new AbortController()
    const session = createStoredSession({ id, sourceUrl, analyzedAt })
    void session.output(format, requestTurnstileToken).then(
      (value) => {
        if (!lifetime.signal.aborted) setLoaded((current) => new Map(current).set(key, value))
      },
      (error_: unknown) => {
        if (lifetime.signal.aborted) return
        setFailure({ key, message: error_ instanceof Error ? error_.message : "Unable to generate output." })
      }
    )
    return () => {
      lifetime.abort()
      session.cancel()
    }
  }, [key, id, sourceUrl, analyzedAt, format, requestTurnstileToken, error])
  return { files: complete, error, retry: () => setFailure(undefined) }
}
