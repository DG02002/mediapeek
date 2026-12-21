export const ANALYZE_WARNING_SOURCE_SIZE_UNKNOWN = "source_size_unknown"
export const ANALYZE_WARNING_ARCHIVE_ENTRY_TRUNCATED = "archive_entry_truncated"
export const ANALYZE_WARNING_FORMAT_GENERATION_FAILED = "format_generation_failed"
export const ANALYZE_WARNING_RANGE_UNSUPPORTED = "source_range_unsupported"
export const warningCodes = [
  ANALYZE_WARNING_RANGE_UNSUPPORTED,
  ANALYZE_WARNING_SOURCE_SIZE_UNKNOWN,
  ANALYZE_WARNING_ARCHIVE_ENTRY_TRUNCATED,
  ANALYZE_WARNING_FORMAT_GENERATION_FAILED,
] as const
export type AnalyzeWarningCode = (typeof warningCodes)[number]
export const errorCodes = [
  "AUTH_REQUIRED",
  "AUTH_INVALID",
  "ANALYZER_AUTH_REQUIRED",
  "ANALYZER_AUTH_INVALID",
  "RATE_LIMITED",
  "VALIDATION_FAILED",
  "CPU_BUDGET_EXCEEDED",
  "CLIENT_ABORTED",
  "UPSTREAM_FETCH_FAILED",
  "INTERNAL_ERROR",
] as const
export type AnalyzeErrorCode = (typeof errorCodes)[number]
export interface AnalyzeError {
  code: AnalyzeErrorCode
  message: string
  retryable: boolean
}
export interface Outputs {
  results: Record<string, string>
  warnings?: ReadonlyArray<AnalyzeWarningCode>
}
export type AnalyzeResponse = { requestId: string } & (
  | ({ success: true } & Outputs)
  | { success: false; error: AnalyzeError; turnstileSiteKey?: string }
)
export function record(value: unknown): value is object {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
export function validWarnings(value: unknown): value is ReadonlyArray<AnalyzeWarningCode> | undefined {
  return (
    value === undefined || (Array.isArray(value) && value.every((item) => warningCodes.some((code) => code === item)))
  )
}
export function validOutputs(value: object): boolean {
  return (
    "results" in value &&
    record(value.results) &&
    Object.values(value.results).every((item) => typeof item === "string") &&
    (!("warnings" in value) || validWarnings(value.warnings))
  )
}
export function validError(value: unknown): value is AnalyzeError {
  return (
    record(value) &&
    "message" in value &&
    typeof value.message === "string" &&
    "retryable" in value &&
    typeof value.retryable === "boolean" &&
    "code" in value &&
    errorCodes.some((code) => code === value.code)
  )
}
export function isAnalyzeResponse(value: unknown): value is AnalyzeResponse {
  return (
    record(value) &&
    "requestId" in value &&
    typeof value.requestId === "string" &&
    "success" in value &&
    (value.success === true
      ? validOutputs(value)
      : value.success === false &&
        "error" in value &&
        validError(value.error) &&
        (!("turnstileSiteKey" in value) ||
          value.turnstileSiteKey === undefined ||
          typeof value.turnstileSiteKey === "string"))
  )
}
