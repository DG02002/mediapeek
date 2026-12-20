import type { AnalysisOutputId } from "../analysis-output-formats"

export interface AnalysisRequest {
  timeoutMs: number
  requestId: string
  url: string
  formats: ReadonlyArray<AnalysisOutputId>
}
export interface AnalyzerBinding {
  analyzeStream(request: AnalysisRequest): Promise<ReadableStream<Uint8Array>>
}
