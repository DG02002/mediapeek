class AnalyzerError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause })
    this.name = new.target.name
  }
}
export class UpstreamFetchError extends AnalyzerError {}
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
