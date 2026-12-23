export const SOURCE_UNREACHABLE =
  "MediaPeek couldn’t connect to the website in this link. The website may be offline, or the address may have a typo. Check the link."
export const SOURCE_TOO_SLOW =
  "The file’s server took too long to answer. It may be offline or very slow. Try again later, or use a different link."
export const SOURCE_WRONG_BYTES =
  "The file’s server sent the wrong part of the file, so MediaPeek couldn’t read it. Try again, or use a different link."
export const SOURCE_STOPPED =
  "The file’s server stopped sending the file before MediaPeek could read it. Try again, or use a different link."
export const SOURCE_EMPTY = "This file is empty (0 bytes), so there is nothing to analyze. Check the link."
export const READ_LIMIT =
  "MediaPeek reads only part of a file, and that wasn’t enough for this one. Your link works, but MediaPeek can’t analyze this file."
export const OUT_OF_TIME =
  "MediaPeek ran out of time before it found the details in this file. The file’s server may be slow. Try again later."
export const NOT_MEDIA =
  "This link works, but it doesn’t open a video, audio or subtitle file that MediaPeek knows. The link may have expired. Open it in your browser to see what it returns."

class AnalyzerError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause })
    this.name = new.target.name
  }
}
export class UpstreamFetchError extends AnalyzerError {}
export class SourceUnavailableError extends UpstreamFetchError {}
export class ValidationFailureError extends AnalyzerError {}
export class ReadBudgetExceededError extends ValidationFailureError {}
export class RateLimitedError extends AnalyzerError {}
export class CpuBudgetExceededError extends AnalyzerError {}
export class AnalyzerReadTimeoutError extends UpstreamFetchError {
  constructor(message = "Fetch stream read timed out") {
    super(message)
    this.name = "AnalyzerReadTimeoutError"
  }
}

export type AnalyzerFailure = UpstreamFetchError | ValidationFailureError | CpuBudgetExceededError | RateLimitedError
export const isAnalyzerFailure = (error: unknown): error is AnalyzerFailure =>
  error instanceof UpstreamFetchError ||
  error instanceof ValidationFailureError ||
  error instanceof CpuBudgetExceededError ||
  error instanceof RateLimitedError
