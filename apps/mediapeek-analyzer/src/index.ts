import type { AnalyzeWarningCode, AnalyzeError } from "@mediapeek/shared/analyze-contract"
import type { AnalyzeStreamEvent } from "@mediapeek/shared/analyze-progress"
import { MEDIAPEEK_PROBLEM_MESSAGE } from "@mediapeek/shared/constants"
import type { AnalysisRequest } from "@mediapeek/shared/contracts/rpc"
import { advanceStream } from "@mediapeek/shared/contracts/stream"
import type { StreamState } from "@mediapeek/shared/contracts/stream"
import { WorkerEntrypoint } from "cloudflare:workers"

import { executeAnalysis } from "./analysis-execution.server"
import {
  NOT_MEDIA,
  SourceUnavailableError,
  ValidationFailureError,
  UpstreamFetchError,
  RateLimitedError,
  CpuBudgetExceededError,
} from "./fetch/error-utils"

function failure(error: unknown): AnalyzeError {
  if (error instanceof ValidationFailureError) {
    return { code: "VALIDATION_FAILED", message: error.message, retryable: false }
  }
  if (error instanceof RateLimitedError) {
    return { code: "RATE_LIMITED", message: error.message, retryable: false }
  }
  if (error instanceof CpuBudgetExceededError) {
    return { code: "CPU_BUDGET_EXCEEDED", message: error.message, retryable: false }
  }
  if (error instanceof UpstreamFetchError) {
    return {
      code: "UPSTREAM_FETCH_FAILED",
      message: error.message,
      retryable: !(error instanceof SourceUnavailableError),
    }
  }
  return { code: "INTERNAL_ERROR", message: MEDIAPEEK_PROBLEM_MESSAGE, retryable: false }
}

export default class AnalyzerService extends WorkerEntrypoint {
  // Cloudflare rejects the upload of a Worker that has only RPC methods.
  fetch() {
    return new Response(null, { status: 404 })
  }

  analyzeStream({ url, formats, requestId, timeoutMs }: AnalysisRequest) {
    const abort = new AbortController()
    const encoder = new TextEncoder()
    let status: StreamState = "open"
    return new ReadableStream({
      type: "bytes",
      start(controller) {
        const emit = (event: AnalyzeStreamEvent) => {
          if (abort.signal.aborted) return
          const action = advanceStream(status, event.type)
          status = action.state
          try {
            if (action.emit) {
              controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"))
            }
            if (action.settle) {
              controller.close()
            }
          } catch (error) {
            abort.abort(error)
            controller.error(error)
          }
        }
        void executeAnalysis({
          url,
          formats,
          signal: abort.signal,
          timeoutMs,
          reportProgress: (stage, title, message, filename) =>
            emit({ type: "progress", stage, title, message, filename, requestId }),
        }).then(
          ({ results, diagnostics }) => {
            if (!Object.keys(results).length) {
              emit({
                type: "error",
                requestId,
                error: { code: "INTERNAL_ERROR", message: NOT_MEDIA, retryable: false },
              })
              return
            }
            const warnings: Array<AnalyzeWarningCode> = []
            if (diagnostics.fetch.rangeUnsupported) warnings.push("source_range_unsupported")
            if (diagnostics.fetch.fileSizeUnknown) {
              warnings.push("source_size_unknown")
            }
            if (diagnostics.fetch.archiveEntryTruncated) {
              warnings.push("archive_entry_truncated")
            }
            if (diagnostics.analysis.objectProcessError || Object.keys(diagnostics.analysis.formatErrors).length) {
              warnings.push("format_generation_failed")
            }
            emit({ type: "success", requestId, results, warnings })
          },
          (error: unknown) => emit({ type: "error", requestId, error: failure(error) })
        )
      },
      cancel(reason) {
        status = advanceStream(status, "cancel").state
        abort.abort(reason)
      },
    })
  }
}
