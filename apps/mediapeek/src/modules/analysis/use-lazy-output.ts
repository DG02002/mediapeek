import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"
import { MEDIAPEEK_PROBLEM_MESSAGE } from "@mediapeek/shared/constants"
import { useEffect, useState } from "react"

import type { AnalysisSession } from "./analysis-session"

type OutputSession = Pick<AnalysisSession, "output">

export function useLazyOutput(
  session: OutputSession | undefined,
  format: AnalysisOutputId,
  wanted: boolean,
  requestTurnstileToken?: () => Promise<string | null>
) {
  const [result, setResult] = useState<{
    session: OutputSession
    format: AnalysisOutputId
    value?: string
    error?: string
  }>()
  const current = result && result.session === session && result.format === format ? result : undefined
  const settled = current !== undefined
  useEffect(() => {
    if (!session || !wanted || settled) return
    const lifetime = new AbortController()
    void session.output(format, requestTurnstileToken).then(
      (value) => {
        if (!lifetime.signal.aborted) setResult({ session, format, value })
      },
      (error: unknown) => {
        if (lifetime.signal.aborted) return
        setResult({ session, format, error: error instanceof Error ? error.message : MEDIAPEEK_PROBLEM_MESSAGE })
      }
    )
    return () => lifetime.abort()
  }, [session, format, wanted, settled, requestTurnstileToken])
  return { value: current?.value, error: current?.error, retry: () => setResult(undefined) }
}
