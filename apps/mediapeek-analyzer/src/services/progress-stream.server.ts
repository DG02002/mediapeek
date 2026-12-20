import type { AnalyzeStreamEvent } from "@mediapeek/shared/analyze-progress"
import {
  ANALYZE_PROGRESS_STREAM_CONTENT_TYPE,
  encodeAnalyzeStreamEvent,
} from "@mediapeek/shared/analyze-progress"
import type { AnalyzeProgressReporter } from "@mediapeek/shared/analyze-progress"
import { advanceStream } from "@mediapeek/shared/contracts/stream"
import type {
  StreamState,
  StreamEvent,
} from "@mediapeek/shared/contracts/stream"

import type { AnalysisExecutionInput } from "./analysis-execution.server"
import {
  classifyAnalyzeError,
  getAnalysisWarnings,
} from "./analyze-responses.server"
import type {
  AnalyzeRequestState,
  AnalyzerAnalysisExecutor,
  AnalyzerResponder,
  RunAnalyzeRequest,
  SetLogContextValue,
} from "./analyze-responses.server"

interface ProgressStreamState {
  requestState: AnalyzeRequestState
  controller?: ReadableStreamDefaultController<Uint8Array>
  encoder: TextEncoder
  signal: AbortSignal
  status: StreamState
}

function transition(
  state: ProgressStreamState,
  event:
    | AnalyzeStreamEvent
    | Exclude<StreamEvent, "progress" | "success" | "error">
) {
  const next = advanceStream(
    state.status,
    typeof event === "string" ? event : event.type
  )
  state.status = next.state
  try {
    if (next.emit && typeof event !== "string") {
      state.controller?.enqueue(
        state.encoder.encode(encodeAnalyzeStreamEvent(event))
      )
      if (next.settle) {
        state.controller?.close()
      }
    } else if (next.settle && event !== "cancel") {
      state.controller?.error(state.signal.reason)
    }
  } finally {
    if (next.settle) {
      finalizeProgressStream(state)
    }
  }
}

const createProgressReporter =
  (state: ProgressStreamState): AnalyzeProgressReporter =>
  (stage, title, message) => {
    if (!state.signal.aborted) {
      transition(state, {
        type: "progress",
        requestId: state.requestState.requestId,
        stage,
        title,
        message,
      })
    }
  }

const classifyProgressAbort = (
  state: ProgressStreamState,
  setLogContextValue: SetLogContextValue
): void => {
  const classified = classifyAnalyzeError(
    state.signal.reason,
    state.requestState.context,
    setLogContextValue
  )

  state.requestState.setStatus(classified.status)
  state.requestState.setSeverity(classified.severity)
}

const finalizeProgressStream = (state: ProgressStreamState): void => {
  const { requestState } = state
  requestState.context.analysis_status = requestState.status
  requestState.finalize()
}

const runProgressAnalysis = async (options: {
  state: ProgressStreamState
  url: string
  formats: AnalysisExecutionInput["formats"]
  cpuBudgetMs: number
  analysisExecutor: AnalyzerAnalysisExecutor
  runAnalyzeRequest: RunAnalyzeRequest
  setLogContextValue: SetLogContextValue
}): Promise<void> => {
  const reportProgress = createProgressReporter(options.state)

  try {
    const result = await options.runAnalyzeRequest({
      url: options.url,
      formats: options.formats,
      cpuBudgetMs: options.cpuBudgetMs,
      logContext: options.state.requestState.context,
      reportProgress,
      signal: options.state.signal,
      analysisExecutor: options.analysisExecutor,
    })

    options.state.signal.throwIfAborted()
    transition(options.state, {
      type: "success",
      requestId: options.state.requestState.requestId,
      results: result.results,
      warnings: getAnalysisWarnings(result.diagnostics),
    })
  } catch (error) {
    const { state, setLogContextValue } = options
    if (state.status !== "open") {
      return
    }
    if (state.signal.aborted) {
      classifyProgressAbort(state, setLogContextValue)
      transition(state, "upstreamAbort")
      return
    }
    const classified = classifyAnalyzeError(
      error,
      state.requestState.context,
      setLogContextValue
    )
    state.requestState.setStatus(classified.status)
    state.requestState.setSeverity(classified.severity)
    transition(state, {
      type: "error",
      requestId: state.requestState.requestId,
      error: {
        code: classified.code,
        message: classified.message,
        retryable: classified.retryable,
      },
    })
  }
}

export const createProgressResponse = (options: {
  context: AnalyzerResponder
  requestState: AnalyzeRequestState
  url: string
  formats: AnalysisExecutionInput["formats"]
  cpuBudgetMs: number
  analysisExecutor: AnalyzerAnalysisExecutor
  runAnalyzeRequest: RunAnalyzeRequest
  setLogContextValue: SetLogContextValue
}): Response => {
  const streamAbortController = new AbortController()

  const signal = AbortSignal.any([
    options.context.req.raw.signal,
    streamAbortController.signal,
  ])

  const streamState: ProgressStreamState = {
    requestState: options.requestState,
    controller: undefined,
    encoder: new TextEncoder(),
    signal,
    status: "open",
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      streamState.controller = controller

      void runProgressAnalysis({
        state: streamState,
        url: options.url,
        formats: options.formats,
        cpuBudgetMs: options.cpuBudgetMs,
        analysisExecutor: options.analysisExecutor,
        runAnalyzeRequest: options.runAnalyzeRequest,
        setLogContextValue: options.setLogContextValue,
      })
    },
    cancel() {
      if (streamState.status !== "open") {
        return
      }
      streamAbortController.abort(
        new DOMException("Analysis stream cancelled.", "AbortError")
      )
      classifyProgressAbort(streamState, options.setLogContextValue)
      transition(streamState, "cancel")
    },
  })

  return new Response(stream, {
    headers: {
      "content-type": ANALYZE_PROGRESS_STREAM_CONTENT_TYPE,
      "cache-control": "no-store",
    },
  })
}
