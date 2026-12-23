import { record, validOutputs, validError } from "./analyze-contract"
import type { AnalyzeError, Outputs } from "./analyze-contract"
export { ANALYZE_PROGRESS_STREAM_CONTENT_TYPE } from "./constants"

const stages = [
  "request_received",
  "initial_fetch_started",
  "waiting_for_first_byte",
  "first_byte_received",
  "initial_segment_reading",
  "no_range_fallback_started",
  "source_range_unsupported",
  "remote_seek_fetch_started",
  "analysis_started",
  "analysis_completed",
] as const
export type AnalyzeProgressStage = (typeof stages)[number]
export type AnalyzeProgressReporter = (
  stage: AnalyzeProgressStage,
  title: string,
  message: string,
  filename?: string
) => Promise<void> | void
export type AnalyzeStreamProgressEvent = {
  type: "progress"
  requestId: string
  stage: AnalyzeProgressStage
  title: string
  message: string
  filename?: string
}
export type AnalyzeStreamSuccessEvent = { type: "success"; requestId: string } & Outputs
export type AnalyzeStreamErrorEvent = { type: "error"; requestId: string; error: AnalyzeError }
export type AnalyzeStreamEvent = AnalyzeStreamProgressEvent | AnalyzeStreamSuccessEvent | AnalyzeStreamErrorEvent
export function isStreamEvent(value: unknown): value is AnalyzeStreamEvent {
  if (!record(value) || !("requestId" in value) || !("type" in value) || typeof value.requestId !== "string") {
    return false
  }
  switch (value.type) {
    case "success":
      return validOutputs(value)
    case "error":
      return "error" in value && validError(value.error)
    case "progress":
      return (
        "stage" in value &&
        "title" in value &&
        "message" in value &&
        stages.some((stage) => stage === value.stage) &&
        typeof value.title === "string" &&
        typeof value.message === "string" &&
        (!("filename" in value) || typeof value.filename === "string")
      )
    default:
      return false
  }
}
export const encodeAnalyzeStreamEvent = (event: AnalyzeStreamEvent) => JSON.stringify(event) + "\n"
