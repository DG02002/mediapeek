import { analysisOutputFormats } from "@mediapeek/shared/analysis-output-formats"
import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"
import type { AnalyzeProgressReporter } from "@mediapeek/shared/analyze-progress"
import { ARCHIVE_SIZING_WARNING, extractFirstFileFromArchive } from "@mediapeek/shared/archive"
import type { ArchiveEntryInspection } from "@mediapeek/shared/archive"
import { getMediaInfoMetadataFilename } from "@mediapeek/shared/filename"
import type { FilenameSource } from "@mediapeek/shared/filename"

import {
  CpuBudgetExceededError,
  isAnalyzerFailure,
  NOT_MEDIA,
  OUT_OF_TIME,
  ReadBudgetExceededError,
  ValidationFailureError,
} from "../fetch/error-utils"
import { isArchiveExtension } from "../fetch/server-utils"
import { createMediaInfo } from "./index"
import type { MediaInfoInstance } from "./index"
import type { JsonMediaInfo, MediaInfoTrack } from "./mediainfo-json"

const DEFAULT_ANALYSIS_TIMEOUT_MS = 25_000
const FORWARD_READ_TIME_SHARE = 0.8
const MATROSKA_FORWARD_READ_TIME_SHARE = 0.3
export interface MediaInfoDiagnostics {
  objectProcessError?: string
  formatErrors: Record<string, string>
}

export interface MediaInfoAnalysis {
  results: Record<string, string>
  diagnostics: MediaInfoDiagnostics
  resolvedFilename: string
  resolvedFilenameSource: FilenameSource
}

type ReadChunk = (size: number, offset: number, signal?: AbortSignal) => Promise<Uint8Array>
export interface AnalyzeMediaBufferOptions {
  fileBuffer: Uint8Array
  fileSize?: number
  filename: string
  filenameSource?: FilenameSource
  requestedFormats?: ReadonlyArray<AnalysisOutputId>
  timeoutMs?: number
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

const assertReadable = (result: JsonMediaInfo, stopped: Error | undefined) => {
  const text = typeof result === "string"
  const sections = text ? result.trim().split(/\r?\n\r?\n/) : (result.media?.track ?? [])
  if (sections.length >= 2) return
  if (stopped) throw stopped
  const recognized = text ? /^Format\s*:/m.test(result) : result.media?.track?.some((track) => "Format" in track)
  if (!recognized) throw new ValidationFailureError(NOT_MEDIA)
}

const isMatroska = (opening: Uint8Array) => [0x1a, 0x45, 0xdf, 0xa3].every((byte, index) => opening[index] === byte)

interface Parser {
  instance: MediaInfoInstance
  full: boolean
}
let idle: Parser | undefined
const waiting = new Set<() => void>()
let busy = false
async function acquire(signal: AbortSignal) {
  signal.throwIfAborted()
  if (!busy) {
    busy = true
    return
  }
  const slot = Promise.withResolvers<void>()
  const cancel = () => {
    if (waiting.delete(slot.resolve)) slot.reject(signal.reason)
  }
  waiting.add(slot.resolve)
  signal.addEventListener("abort", cancel, { once: true })
  try {
    await slot.promise
  } finally {
    signal.removeEventListener("abort", cancel)
  }
}
function release(parser: Parser | undefined, reusable: boolean) {
  const next = waiting.values().next().value
  if (next) {
    waiting.delete(next)
    next()
  } else busy = false
  if (reusable) idle = parser
  else parser?.instance.close()
}
export async function analyzeMediaBuffer({
  fileBuffer,
  fileSize = fileBuffer.length,
  filename,
  filenameSource = "url",
  requestedFormats,
  timeoutMs = DEFAULT_ANALYSIS_TIMEOUT_MS,
  archiveEntry,
  remoteReadChunk,
  reportProgress,
  signal: client,
}: AnalyzeMediaBufferOptions): Promise<MediaInfoAnalysis> {
  const timeout = AbortSignal.timeout(timeoutMs)
  const signal = client ? AbortSignal.any([client, timeout]) : timeout
  signal.throwIfAborted()
  const inner = getArchiveFilename(fileBuffer, filename, archiveEntry)
  const archiveName = inner ? filename : undefined
  const diagnostics: MediaInfoDiagnostics = { formatErrors: {} }
  const state: FormatState = {
    results: {},
    diagnostics,
    displayFilename: inner ?? filename,
    resolvedFilenameSource: inner ? "archive-inner" : filenameSource,
  }
  // Matroska lists its tracks before the media data, so a shorter walk already has them all.
  const walkShare = isMatroska(fileBuffer) ? MATROSKA_FORWARD_READ_TIME_SHARE : FORWARD_READ_TIME_SHARE
  const walkUntil = performance.now() + timeoutMs * walkShare
  let nextOffset = 0
  let stopped: Error | undefined
  // MediaInfo can walk a whole file to refine averages. An empty chunk ends the walk and keeps what it already found.
  const read: ReadChunk = async (size, offset) => {
    signal.throwIfAborted()
    if (!remoteReadChunk) return fileBuffer.subarray(offset, offset + size)
    const walking = offset > 0 && offset === nextOffset
    const walkDeadline = walking ? AbortSignal.timeout(Math.max(0, walkUntil - performance.now())) : undefined
    try {
      const chunk = await remoteReadChunk(size, offset, walkDeadline ? AbortSignal.any([signal, walkDeadline]) : signal)
      signal.throwIfAborted()
      nextOffset = offset + chunk.length
      return chunk
    } catch (error) {
      signal.throwIfAborted()
      if (walkDeadline?.aborted) {
        stopped = new CpuBudgetExceededError(OUT_OF_TIME, error)
      } else if (error instanceof ReadBudgetExceededError) {
        stopped = error
      } else {
        throw error
      }
      return new Uint8Array(0)
    }
  }
  let parser: Parser | undefined
  let acquired = false
  let reusable = false
  try {
    await acquire(signal)
    acquired = true
    signal.throwIfAborted()
    parser = idle
    idle = undefined
    for (const key of analysisOutputFormats.parse(requestedFormats)) {
      // MediaInfo retains Complete mode across resets within a WASM instance.
      const full = analysisOutputFormats.isFull(key)
      if (parser?.full && !full) {
        parser.instance.close()
        parser = undefined
      }
      parser ??= { instance: await createMediaInfo(), full }
      parser.full = full
      const { instance } = parser
      signal.throwIfAborted()
      instance.options.chunkSize = 256 * 1024
      instance.options.coverData = false
      if (!Object.keys(state.results).length) {
        await reportProgress?.(
          "analysis_started",
          "Running Media Analysis",
          "MediaInfo is parsing the bytes fetched from the source."
        )
      }
      signal.throwIfAborted()
      analysisOutputFormats.configure(key, instance)
      stopped = undefined
      try {
        const resultData = await instance.analyzeData(() => fileSize, read)
        signal.throwIfAborted()
        assertReadable(resultData, stopped)
        if (key === "json" || key === "normalJson") {
          state.results[key] = processObjectResult({
            resultData,
            filename,
            filenameSource,
            archiveName,
            archiveEntry,
            state,
          })
        } else {
          const value = instance.inform()
          state.results[key] = insertTextFilename(value, state.displayFilename)
        }
      } catch (error) {
        signal.throwIfAborted()
        if (isAnalyzerFailure(error) && !Object.keys(state.results).length) {
          throw error
        }
        diagnostics.formatErrors[key] = error instanceof Error ? error.message : String(error)
        instance.close()
        parser = undefined
      }
    }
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
      throw new CpuBudgetExceededError(OUT_OF_TIME, error)
    }
    signal.throwIfAborted()
    throw error
  } finally {
    if (acquired) release(parser, reusable)
  }
}
