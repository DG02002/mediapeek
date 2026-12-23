import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"

import { useLazyOutput } from "~/modules/analysis/use-lazy-output"
import type { StoredReport } from "~/modules/reports/report-storage"
import { useStoredSession } from "~/modules/reports/use-stored-session"

export type SavedFile = Pick<StoredReport, "id" | "filename" | "outputs" | "sourceUrl" | "analyzedAt">

function useCompleteFile<T extends SavedFile | undefined>(
  file: T,
  format: AnalysisOutputId,
  enabled: boolean,
  requestTurnstileToken?: () => Promise<string | null>
) {
  const missing = file !== undefined && file.outputs[format] === undefined
  const { value, error, retry } = useLazyOutput(
    useStoredSession(file),
    format,
    enabled && missing,
    requestTurnstileToken
  )
  const complete = missing && value !== undefined ? { ...file, outputs: { ...file.outputs, [format]: value } } : file
  return { file: complete, ready: !missing || value !== undefined, error: missing ? error : undefined, retry }
}

export function useMissingOutput(
  baseFile: SavedFile,
  targetFile: SavedFile | undefined,
  format: AnalysisOutputId,
  requestTurnstileToken?: () => Promise<string | null>
) {
  const base = useCompleteFile(baseFile, format, targetFile !== undefined, requestTurnstileToken)
  const target = useCompleteFile(targetFile, format, base.ready, requestTurnstileToken)
  const failed = base.error === undefined ? target : base
  return { base: base.file, target: target.file, error: failed.error, retry: failed.retry }
}
