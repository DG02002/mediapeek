import type { AnalysisOutputId, AnalysisOutputResults } from "@mediapeek/shared/analysis-output-formats"
import { isAnalyzeResponse } from "@mediapeek/shared/analyze-contract"
import type { AnalyzeWarningCode, AnalyzeResponse } from "@mediapeek/shared/analyze-contract"
import type { AnalyzeProgressStage } from "@mediapeek/shared/analyze-progress"
import { ANALYZE_PROGRESS_STREAM_CONTENT_TYPE } from "@mediapeek/shared/analyze-progress"
import { MEDIAPEEK_PROBLEM_MESSAGE } from "@mediapeek/shared/constants"

import { ANALYSIS_REQUEST_TIMEOUT_MS, ANALYSIS_RETRY_BACKOFF_MS, MAX_ANALYSIS_RETRIES } from "~/constants"
import { isAnalyzeProgressStreamResponse, readAnalyzeStreamResponse } from "~/lib/analyze-stream"

import { checkpoint, startTiming } from "./analysis-timing"
import type { Timings } from "./analysis-timing"

const RETRYABLE_HTTP_STATUSES = new Set([502, 503, 504])
class AnalysisRequestError extends Error {
  readonly retryable: boolean
  readonly status?: number
  readonly code?: string
  readonly siteKey?: string
  constructor(
    message: string,
    retryable = false,
    options: { readonly status?: number; readonly code?: string; siteKey?: string; cause?: unknown } = {}
  ) {
    super(message, { cause: options.cause })
    this.retryable = retryable
    this.status = options.status
    this.code = options.code
    this.siteKey = options.siteKey
  }
}

const waitForRetry = (durationMs: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      signal.removeEventListener("abort", handleAbort)
      resolve()
    }, durationMs)
    const handleAbort = () => {
      clearTimeout(timeoutId)
      signal.removeEventListener("abort", handleAbort)
      reject(signal.reason)
    }
    signal.addEventListener("abort", handleAbort, { once: true })
  })
export interface AnalysisResult {
  readonly timings?: Timings
  readonly url: string
  readonly requestId?: string
  readonly outputs: Readonly<AnalysisOutputResults>
  readonly warnings?: ReadonlyArray<AnalyzeWarningCode>
}

export interface AnalysisProgress {
  readonly timings?: Timings
  readonly observedAt?: number
  readonly stage?: AnalyzeProgressStage
  readonly extraRead?: boolean
  readonly title: string
  readonly message: string
  readonly filename?: string
}

type AnalysisSessionSnapshot =
  | { readonly phase: "idle" }
  | { readonly phase: "analyzing"; readonly url: string; readonly progress?: AnalysisProgress }
  | { readonly phase: "ready"; readonly analysis: AnalysisResult }
  | {
      readonly phase: "failed"
      readonly timings: Timings
      readonly failedStep: keyof Timings
      readonly url: string
      readonly message: string
      readonly filename?: string
    }
export interface AnalysisSession {
  getSnapshot(this: void): AnalysisSessionSnapshot
  subscribe(this: void, listener: () => void): () => void
  analyze(
    url: string,
    turnstileToken?: string,
    requestTurnstileToken?: (siteKey?: string, signal?: AbortSignal) => Promise<string | null>
  ): Promise<AnalysisResult>
  output(
    format: AnalysisOutputId,
    requestTurnstileToken?: (siteKey?: string, signal?: AbortSignal) => Promise<string | null>
  ): Promise<string>
  cancel(): void
  dispose(): void
}

interface AnalysisSessionOptions {
  readonly delay?: typeof waitForRetry
  readonly schedule?: typeof scheduleTimeout
  readonly initialAnalysis?: AnalysisResult
}

const readAnalyzeResponse = async (response: Response): Promise<AnalyzeResponse> => {
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new AnalysisRequestError(MEDIAPEEK_PROBLEM_MESSAGE, true)
  }
  if (!isAnalyzeResponse(payload)) {
    throw new AnalysisRequestError(MEDIAPEEK_PROBLEM_MESSAGE, true)
  }
  return payload
}

type Challenge = Parameters<AnalysisSession["analyze"]>[2]
type Progress = (progress: AnalysisProgress) => void
async function request(
  url: string,
  format: ReadonlyArray<AnalysisOutputId>,
  signal: AbortSignal,
  token?: string,
  onProgress?: Progress
) {
  const headers = new Headers({ "Content-Type": "application/json" })
  if (onProgress) {
    headers.set("Accept", ANALYZE_PROGRESS_STREAM_CONTENT_TYPE)
  }
  if (token) {
    headers.set("CF-Turnstile-Response", token)
  }
  const response = await fetch("/resource/analyze", {
    method: "POST",
    headers,
    signal,
    body: JSON.stringify({ url, format }),
  })
  if (isAnalyzeProgressStreamResponse(response)) {
    let extraRead = false
    const terminal = await readAnalyzeStreamResponse(response, ({ stage, title, message, filename }) => {
      if (stage === "remote_seek_fetch_started") extraRead = true
      onProgress?.({ stage, title, message, filename, extraRead })
    })
    if (terminal.type === "error") {
      throw new AnalysisRequestError(terminal.error.message, terminal.error.retryable, {
        status: response.status,
        code: terminal.error.code,
      })
    }
    return terminal
  }
  const data = await readAnalyzeResponse(response)
  if (response.ok && data.success) return data
  const error = data.success ? undefined : data.error
  throw new AnalysisRequestError(
    error?.message ?? MEDIAPEEK_PROBLEM_MESSAGE,
    error?.retryable ?? RETRYABLE_HTTP_STATUSES.has(response.status),
    { status: response.status, code: error?.code, siteKey: data.success ? undefined : data.turnstileSiteKey }
  )
}
const isTurnstileChallenge = (error: unknown): error is AnalysisRequestError =>
  error instanceof AnalysisRequestError &&
  error.status === 403 &&
  (error.code === "AUTH_REQUIRED" || error.code === "AUTH_INVALID")
// Browsers report a lost connection as a TypeError with their own wording, such as "Failed to fetch" or "Load failed".
function visitorError(error: unknown) {
  if (error instanceof AnalysisRequestError) return error
  const message =
    error instanceof TypeError
      ? "Your browser lost its connection to MediaPeek. Check your internet connection, then try again."
      : MEDIAPEEK_PROBLEM_MESSAGE
  return new AnalysisRequestError(message, false, { cause: error })
}
function scheduleTimeout(expire: () => void) {
  const id = setTimeout(expire, ANALYSIS_REQUEST_TIMEOUT_MS)
  return () => clearTimeout(id)
}
export const createBrowserAnalysisSession = (options: AnalysisSessionOptions = {}): AnalysisSession => {
  let snapshot: AnalysisSessionSnapshot = options.initialAnalysis
    ? { phase: "ready", analysis: options.initialAnalysis }
    : { phase: "idle" }
  const activeControllers = new Set<AbortController>()
  let isDisposed = false
  let analysisGeneration = 0
  const listeners = new Set<() => void>()
  const pendingOutputs = new Map<AnalysisOutputId, Promise<string>>()
  const publish = (nextSnapshot: AnalysisSessionSnapshot) => {
    if (isDisposed) return
    snapshot = nextSnapshot
    for (const listener of listeners) {
      listener()
    }
  }
  async function run(
    url: string,
    format: ReadonlyArray<AnalysisOutputId>,
    challenge?: Challenge,
    token?: string,
    progress?: Progress
  ) {
    let attempt = 0
    let verified = false
    const { schedule = scheduleTimeout, delay = waitForRetry } = options
    for (;;) {
      const controller = new AbortController()
      activeControllers.add(controller)
      const { signal } = controller
      const expire = () =>
        controller.abort(
          new DOMException(
            "MediaPeek took too long to answer. The file’s server may be slow. Try again later.",
            "TimeoutError"
          )
        )
      let clear = schedule(expire)
      try {
        const outcome = await request(
          url,
          format,
          signal,
          token,
          progress
            ? (value) => {
                clear()
                clear = schedule(expire)
                progress(value)
              }
            : undefined
        )
        signal.throwIfAborted()
        return outcome
      } catch (error) {
        clear()
        signal.throwIfAborted()
        if (isTurnstileChallenge(error) && challenge && !verified) {
          token = (await challenge(error.siteKey, signal)) ?? undefined
          signal.throwIfAborted()
          if (!token) {
            throw new AnalysisRequestError(
              "You closed the security check, so MediaPeek didn’t analyze this link. Try again to open it."
            )
          }
          verified = true
          continue
        }
        if (
          attempt >= MAX_ANALYSIS_RETRIES ||
          !(error instanceof TypeError || (error instanceof AnalysisRequestError && error.retryable))
        ) {
          throw visitorError(error)
        }
        attempt++
        progress?.({
          title: "Trying again",
          message: `The last try didn’t finish. Trying again (${String(attempt)} of ${String(MAX_ANALYSIS_RETRIES)}).`,
        })
        signal.throwIfAborted()
        await delay(ANALYSIS_RETRY_BACKOFF_MS * attempt, signal)
        signal.throwIfAborted()
        token = undefined
        verified = false
      } finally {
        clear()
        activeControllers.delete(controller)
      }
    }
  }
  async function analyze(url: string, token?: string, challenge?: Challenge) {
    abortRequests()
    const generation = analysisGeneration
    function update(next: AnalysisSessionSnapshot) {
      if (generation === analysisGeneration) {
        publish(next)
      }
    }
    const measure = startTiming()
    let failedStep: keyof Timings = "connect"
    let filename: string | undefined
    update({ phase: "analyzing", url })
    try {
      const { requestId, results, warnings } = await run(url, ["json"], challenge, token, (progress) => {
        failedStep = progress.stage ? checkpoint[progress.stage] : "connect"
        filename = progress.filename ?? filename
        update({
          phase: "analyzing",
          url,
          progress: { ...progress, filename, timings: measure(progress.stage), observedAt: Date.now() },
        })
      })
      const analysis = { url, requestId, outputs: results, warnings, timings: measure() }
      update({ phase: "ready", analysis })
      return analysis
    } catch (error) {
      update({
        phase: "failed",
        url,
        timings: measure(),
        failedStep,
        filename,
        message: error instanceof Error ? error.message : MEDIAPEEK_PROBLEM_MESSAGE,
      })
      throw error
    }
  }
  const output = async (
    format: AnalysisOutputId,
    requestTurnstileToken?: (siteKey?: string, signal?: AbortSignal) => Promise<string | null>
  ): Promise<string> => {
    if (snapshot.phase !== "ready") {
      throw new Error("Analyze a URL before requesting another format.")
    }
    const cached = snapshot.analysis.outputs[format]
    if (cached !== undefined) return cached
    const pending = pendingOutputs.get(format)
    if (pending) return pending
    const { analysis } = snapshot
    const generation = analysisGeneration
    const request = run(analysis.url, [format], requestTurnstileToken)
      .then((outcome) => {
        const results: Partial<AnalysisOutputResults> = outcome.results
        const content = results[format]
        if (content === undefined) {
          throw new Error(`No ${format.toUpperCase()} content returned.`)
        }
        if (generation === analysisGeneration && snapshot.phase === "ready") {
          publish({
            phase: "ready",
            analysis: { ...snapshot.analysis, outputs: { ...snapshot.analysis.outputs, [format]: content } },
          })
        }
        return content
      })
      .finally(() => {
        if (pendingOutputs.get(format) === request) {
          pendingOutputs.delete(format)
        }
      })
    pendingOutputs.set(format, request)
    return request
  }
  function abortRequests() {
    analysisGeneration++
    pendingOutputs.clear()
    for (const controller of activeControllers) {
      controller.abort(new DOMException("Analysis request cancelled.", "AbortError"))
    }
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    analyze,
    output,
    cancel() {
      abortRequests()
      if (snapshot.phase !== "ready") {
        publish({ phase: "idle" })
      }
    },
    dispose() {
      isDisposed = true
      abortRequests()
      listeners.clear()
    },
  }
}

export const createBrowserAnalysisSessionForOutputs = (options: {
  readonly url: string
  readonly outputs: Readonly<AnalysisOutputResults>
}): AnalysisSession => createBrowserAnalysisSession({ initialAnalysis: options })
