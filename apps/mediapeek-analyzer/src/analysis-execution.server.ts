import type { AnalyzeProgressReporter } from "@mediapeek/shared/analyze-progress"
import type { AnalysisRequest } from "@mediapeek/shared/contracts/rpc"

import type { FetchDiagnostics } from "./fetch/media-fetch.server"
import { fetchMediaChunk } from "./fetch/media-fetch.server"
import type { MediaInfoDiagnostics } from "./mediainfo/mediainfo.server"
import { analyzeMediaBuffer } from "./mediainfo/mediainfo.server"

type Input = Pick<AnalysisRequest, "url" | "formats"> & {
  signal: AbortSignal
  cpuBudgetMs: number
  reportProgress: AnalyzeProgressReporter
}
export async function executeAnalysis({
  url,
  formats,
  signal,
  cpuBudgetMs,
  reportProgress,
}: Input): Promise<{
  results: Record<string, string>
  diagnostics: { fetch: FetchDiagnostics; analysis: MediaInfoDiagnostics }
}> {
  signal.throwIfAborted()
  await reportProgress("request_received", "Analyzer Started", "Checking the source.")
  const source = await fetchMediaChunk({ initialUrl: url, reportProgress, signal })
  signal.throwIfAborted()
  const { results, diagnostics } = await analyzeMediaBuffer({
    fileBuffer: source.buffer,
    fileSize: source.fileSize,
    filename: source.filename,
    filenameSource: source.filenameSource,
    requestedFormats: formats,
    cpuBudgetMs,
    archiveEntry: source.archiveEntry,
    remoteReadChunk: source.byteSource?.readChunk,
    reportProgress,
    signal,
  })
  return { results, diagnostics: { fetch: source.diagnostics, analysis: diagnostics } }
}
