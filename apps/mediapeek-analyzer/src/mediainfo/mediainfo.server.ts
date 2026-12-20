import { analysisOutputFormats } from "@mediapeek/shared/analysis-output-formats"
import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"
import type { AnalyzeProgressReporter } from "@mediapeek/shared/analyze-progress"
import { ARCHIVE_SIZING_WARNING, extractFirstFileFromArchive } from "@mediapeek/shared/archive"
import type { ArchiveEntryInspection } from "@mediapeek/shared/archive"
import { getMediaInfoMetadataFilename } from "@mediapeek/shared/filename"
import type { FilenameSource } from "@mediapeek/shared/filename"

import { CpuBudgetExceededError, isAnalyzerFailure } from "../fetch/error-utils"
import { isArchiveExtension } from "../fetch/server-utils"
import { createMediaInfo } from "./index"
import type { MediaInfoInstance } from "./index"
import type { JsonMediaInfo, MediaInfoTrack } from "./mediainfo-json"

const DEFAULT_ANALYSIS_CPU_BUDGET_MS = 25_000
export interface MediaInfoDiagnostics {
  wasmLoadTimeMs: number
  factoryCreateTimeMs: number
  formatGenerationTimes: Record<string, number>
  totalAnalysisTimeMs: number
  wasmLoadError?: string
  objectProcessError?: string
  formatErrors: Record<string, string>
  archiveFilename?: string
}

export interface MediaInfoAnalysis {
  results: Record<string, string>
  diagnostics: MediaInfoDiagnostics
  resolvedFilename: string
  resolvedFilenameSource: FilenameSource
}

type ReadChunk = (size: number, offset: number) => Promise<Uint8Array>
export interface AnalyzeMediaBufferOptions {
  fileBuffer: Uint8Array
  fileSize?: number
  filename: string
  filenameSource?: FilenameSource
  requestedFormats?: ReadonlyArray<AnalysisOutputId>
  cpuBudgetMs?: number
  archiveEntry?: ArchiveEntryInspection
  remoteReadChunk?: ReadChunk
  reportProgress?: AnalyzeProgressReporter
  signal?: AbortSignal
}
type FormatState = {
  results: Record<string, string>
  diagnostics: MediaInfoDiagnostics
  displayFilename: string
  resolvedFilenameSource: FilenameSource
}
const getArchiveFilename = (fileBuffer: Uint8Array, filename: string, archiveEntry?: ArchiveEntryInspection) =>
  archiveEntry?.name ?? (isArchiveExtension(filename) ? extractFirstFileFromArchive(fileBuffer) : null)
const findTextFilenameInsertIndex = (lines: Array<string>, generalIndex: number) => {
  for (let index = generalIndex + 1; index < lines.length; index += 1) {
    if (lines[index].trim().startsWith("Unique ID")) return index + 1
    if (lines[index].trim() === "") break
  }
  return generalIndex + 1
}

const insertTextFilename = (result: string, filename: string) => {
  if (result.includes("Complete name")) return result
  const lines = result.split("\n")
  const generalIndex = lines.findIndex((line) => line.trim().startsWith("General"))
  if (generalIndex === -1) return result
  const insertIndex = findTextFilenameInsertIndex(lines, generalIndex)
  const padding = " ".repeat(41 - "Complete name".length)
  lines.splice(insertIndex, 0, "Complete name" + padding + ": " + filename)
  return lines.join("\n")
}

interface ArchiveSizingFields {
  Archive_Sizing_Status: ArchiveEntryInspection["sizeStatus"]
  Archive_Sizing_Source: ArchiveEntryInspection["sizeSource"]
  Archive_Sizing_Warning?: string
}

const getArchiveFields = (archiveEntry: ArchiveEntryInspection): ArchiveSizingFields => {
  const fields: ArchiveSizingFields = {
    Archive_Sizing_Status: archiveEntry.sizeStatus,
    Archive_Sizing_Source: archiveEntry.sizeSource,
  }
  if (archiveEntry.sizeStatus === "estimated") {
    fields.Archive_Sizing_Warning = ARCHIVE_SIZING_WARNING
  }
  return fields
}

const applyArchiveFields = (track: MediaInfoTrack, archiveEntry?: ArchiveEntryInspection): void => {
  if (!archiveEntry) return
  Object.assign(track, getArchiveFields(archiveEntry))
}

const processObjectResult = (options: {
  resultData: JsonMediaInfo
  filename: string
  filenameSource: FilenameSource
  archiveName?: string
  archiveEntry?: ArchiveEntryInspection
  state: FormatState
}) => {
  try {
    const json = options.resultData
    if (typeof json === "string") {
      throw new Error("Expected a MediaInfo object.")
    }
    if (!json.media?.track) return JSON.stringify(json)
    const tracks = json.media.track.map((track) => {
      if (track["@type"] !== "General") return track
      const metadataFallback =
        options.state.resolvedFilenameSource === "url" && options.filenameSource === "url"
          ? getMediaInfoMetadataFilename(track)
          : undefined
      if (metadataFallback) {
        options.state.displayFilename = metadataFallback.filename
        options.state.resolvedFilenameSource = metadataFallback.source
      }
      const updatedTrack = { ...track, CompleteName: options.state.displayFilename }
      if (options.archiveName) {
        Object.assign(updatedTrack, { Archive_Name: options.archiveName })
      }
      applyArchiveFields(updatedTrack, options.archiveEntry)
      return updatedTrack
    })
    return JSON.stringify({ ...json, media: { ...json.media, track: tracks } })
  } catch (error) {
    options.state.diagnostics.objectProcessError = error instanceof Error ? error.message : String(error)
    return "{}"
  }
}

// Check out the idle heap before awaiting anything so concurrent requests cannot share a parser.
let idleInstance: MediaInfoInstance | undefined
function release(parser: MediaInfoInstance, reusable: boolean) {
  if (reusable && !idleInstance) {
    idleInstance = parser
  } else {
    parser.close()
  }
}
export async function analyzeMediaBuffer({
  fileBuffer,
  fileSize = fileBuffer.length,
  filename,
  filenameSource = "url",
  requestedFormats,
  cpuBudgetMs = DEFAULT_ANALYSIS_CPU_BUDGET_MS,
  archiveEntry,
  remoteReadChunk,
  reportProgress,
  signal: client,
}: AnalyzeMediaBufferOptions): Promise<MediaInfoAnalysis> {
  const timeout = AbortSignal.timeout(cpuBudgetMs)
  const signal = client ? AbortSignal.any([client, timeout]) : timeout
  signal.throwIfAborted()
  const start = performance.now()
  const inner = getArchiveFilename(fileBuffer, filename, archiveEntry)
  const archiveName = inner ? filename : undefined
  const diagnostics: MediaInfoDiagnostics = {
    wasmLoadTimeMs: 0,
    factoryCreateTimeMs: 0,
    formatGenerationTimes: {},
    totalAnalysisTimeMs: 0,
    formatErrors: {},
    archiveFilename: archiveName,
  }
  const state: FormatState = {
    results: {},
    diagnostics,
    displayFilename: inner ?? filename,
    resolvedFilenameSource: inner ? "archive-inner" : filenameSource,
  }
  const read: ReadChunk = async (size, offset) => {
    signal.throwIfAborted()
    const chunk = remoteReadChunk ? await remoteReadChunk(size, offset) : fileBuffer.subarray(offset, offset + size)
    signal.throwIfAborted()
    return chunk
  }
  let parser = idleInstance
  idleInstance = undefined
  let reusable = false
  try {
    for (const key of analysisOutputFormats.parse(requestedFormats)) {
      if (!parser) {
        parser = await createMediaInfo()
        diagnostics.wasmLoadTimeMs = parser.wasmLoadTimeMs ?? 0
        diagnostics.factoryCreateTimeMs = parser.factoryCreateTimeMs ?? 0
      }
      signal.throwIfAborted()
      parser.options.chunkSize = 256 * 1024
      parser.options.coverData = false
      if (!Object.keys(state.results).length) {
        await reportProgress?.(
          "analysis_started",
          "Running Media Analysis",
          "MediaInfo is parsing the bytes fetched from the source."
        )
      }
      signal.throwIfAborted()
      const started = performance.now()
      const label = analysisOutputFormats.configure(key, parser)
      try {
        const resultData = await parser.analyzeData(() => fileSize, read)
        signal.throwIfAborted()
        if (key === "json") {
          state.results.json = processObjectResult({
            resultData,
            filename,
            filenameSource,
            archiveName,
            archiveEntry,
            state,
          })
        } else {
          const value = parser.inform()
          state.results[key] = key === "text" ? insertTextFilename(value, state.displayFilename) : value
        }
        diagnostics.formatGenerationTimes[key] = Math.round(performance.now() - started)
      } catch (error) {
        signal.throwIfAborted()
        if (isAnalyzerFailure(error)) {
          throw error
        }
        state.results[key] = "Error generating " + label + " view."
        diagnostics.formatErrors[key] = error instanceof Error ? error.message : String(error)
        parser.close()
        parser = undefined
      }
    }
    diagnostics.totalAnalysisTimeMs = Math.round(performance.now() - start)
    await reportProgress?.(
      "analysis_completed",
      "Analysis Complete",
      "Media analysis finished. Preparing the final response."
    )
    signal.throwIfAborted()
    reusable = !diagnostics.objectProcessError && !Object.keys(diagnostics.formatErrors).length
    return {
      results: state.results,
      diagnostics,
      resolvedFilename: state.displayFilename,
      resolvedFilenameSource: state.resolvedFilenameSource,
    }
  } catch (error) {
    if (timeout.aborted && signal.reason === timeout.reason) {
      throw new CpuBudgetExceededError("Media analysis timed out.", error)
    }
    signal.throwIfAborted()
    throw error
  } finally {
    if (parser) {
      release(parser, reusable)
    }
  }
}
