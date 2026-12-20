import type {
  AnalyzeWarningCode,
  AnalyzeError,
} from "@mediapeek/shared/analyze-contract"
import type { AnalyzeStreamEvent } from "@mediapeek/shared/analyze-progress"
import type { AnalysisRequest } from "@mediapeek/shared/contracts/rpc"
import { advanceStream } from "@mediapeek/shared/contracts/stream"
import type { StreamState } from "@mediapeek/shared/contracts/stream"
import { WorkerEntrypoint } from "cloudflare:workers"

import { executeAnalysis } from "./analysis-execution.server"
import {
  ValidationFailureError,
  UpstreamFetchError,
  RateLimitedError,
  CpuBudgetExceededError,
  DiagnosticsError,
} from "./fetch/error-utils"

function failure(cause: unknown): AnalyzeError {
  const error = cause instanceof DiagnosticsError ? cause.cause : cause
  if (error instanceof ValidationFailureError) {
    return {
      code: "VALIDATION_FAILED",
      message: error.message,
      retryable: false,
    }
  }
  if (error instanceof RateLimitedError) {
    return {
      code: "RATE_LIMITED",
      message: "The source is rate limiting requests.",
      retryable: true,
    }
  }
  if (error instanceof CpuBudgetExceededError) {
    return {
      code: "CPU_BUDGET_EXCEEDED",
      message: "Analysis timed out.",
      retryable: true,
    }
  }
  if (error instanceof UpstreamFetchError) {
    return {
      code: "UPSTREAM_FETCH_FAILED",
      message: error.message,
      retryable: true,
    }
  }
  return {
    code: "INTERNAL_ERROR",
    message: "Unable to analyze this file.",
    retryable: false,
  }
}

export default class AnalyzerService extends WorkerEntrypoint {
  analyzeStream({ url, formats, requestId }: AnalysisRequest) {
    const abort = new AbortController()
    const encoder = new TextEncoder()
    let status: StreamState = "open"
    return new ReadableStream({
      type: "bytes",
      start(controller) {
        const emit = (event: AnalyzeStreamEvent) => {
          const action = advanceStream(status, event.type)
          status = action.state
          if (action.emit) {
            controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"))
          }
          if (action.settle) {
            controller.close()
          }
        }
        void executeAnalysis({
          url,
          formats,
          signal: abort.signal,
          cpuBudgetMs: 25_000,
          reportProgress: (stage, title, message) =>
            emit({ type: "progress", stage, title, message, requestId }),
        }).then(
          ({ results, diagnostics }) => {
            const warnings: Array<AnalyzeWarningCode> = []
            if (diagnostics.fetch.fileSizeUnknown) {
              warnings.push("source_size_unknown")
            }
            if (diagnostics.fetch.archiveEntryTruncated) {
              warnings.push("archive_entry_truncated")
            }
            if (
              diagnostics.analysis.objectProcessError ||
              Object.keys(diagnostics.analysis.formatErrors).length
            ) {
              warnings.push("format_generation_failed")
            }
            emit({ type: "success", requestId, results, warnings })
          },
          (error: unknown) =>
            emit({ type: "error", requestId, error: failure(error) })
        )
      },
      cancel(reason) {
        status = advanceStream(status, "cancel").state
        abort.abort(reason)
      },
    })
  }
}
