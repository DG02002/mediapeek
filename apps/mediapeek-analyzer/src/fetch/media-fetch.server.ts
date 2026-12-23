import type { AnalyzeProgressReporter } from "@mediapeek/shared/analyze-progress"
import { hasArchiveHeader, inspectArchiveEntry } from "@mediapeek/shared/archive"
import type { ArchiveEntryInspection } from "@mediapeek/shared/archive"
import { readStreamBytesWithinLimit } from "@mediapeek/shared/contracts/stream"
import { parseContentDispositionFilename } from "@mediapeek/shared/filename"
import type { FilenameSource } from "@mediapeek/shared/filename"

import { AnalyzerReadTimeoutError, RateLimitedError, UpstreamFetchError, ValidationFailureError } from "./error-utils"
import {
  assertByteFetchStatus,
  createExternalReadSignal,
  createRemoteByteSource,
  getExternalReadError,
  ARCHIVE_INITIAL_READ_BYTES,
  readResponseBodyWithinLimit,
} from "./remote-byte-source"
import type { MediaByteSource } from "./remote-byte-source"
import { safeMediaFetch } from "./safe-media-fetch.server"
import { extractFilenameFromUrl, getEmulationHeaders, isArchiveExtension, validateUrl } from "./server-utils"
import { resolveSource } from "./source-resolver"

const INITIAL_RANGE_BYTES = 512 * 1024
const NO_RANGE_FALLBACK_MAX_BYTES = 4 * 1024 * 1024
export interface FetchDiagnostics {
  fileSizeUnknown?: boolean
  rangeUnsupported?: boolean
  archiveEntryTruncated?: boolean
  seekFetchCount?: number
  seekBytesFetched?: number
}
interface MediaFetchResult {
  buffer: Uint8Array
  byteSource?: MediaByteSource
  filename: string
  filenameSource: FilenameSource
  fileSize?: number
  diagnostics: FetchDiagnostics
  innerFilename?: string
  archiveEntry?: ArchiveEntryInspection
}
interface FetchOptions {
  initialUrl: string
  chunkSize?: number
  reportProgress?: AnalyzeProgressReporter
  signal?: AbortSignal
}
function fileLength(response: Response) {
  const range = response.status === 206 ? response.headers.get("content-range") : null
  const length =
    range?.match(/\/(\d+)$/)?.[1] ?? (response.status === 206 ? null : response.headers.get("content-length"))
  if (!length || !/^\d+$/.test(length)) return undefined
  const bytes = Number(length)
  return Number.isSafeInteger(bytes) ? bytes : undefined
}
function disposition(response: Response) {
  return parseContentDispositionFilename(response.headers.get("content-disposition"))
}
async function readEntry(raw: Uint8Array, entry: ArchiveEntryInspection) {
  const { dataOffset, compressedSize, compression, archiveKind } = entry
  if (dataOffset === undefined || dataOffset >= raw.length) return null
  const prefix = raw.subarray(dataOffset, compressedSize === undefined ? undefined : dataOffset + compressedSize)
  if (archiveKind === "tar" || compression === "stored") return prefix
  if (compression !== "deflate" || !prefix.length) return null
  const stream = new Blob([prefix.slice()]).stream().pipeThrough(new DecompressionStream("deflate-raw"))
  const reader = stream.getReader()
  const bytes = new Uint8Array(ARCHIVE_INITIAL_READ_BYTES)
  let size = 0
  try {
    while (size < bytes.length) {
      const { done, value } = await reader.read()
      if (done) break
      const part = value.subarray(0, bytes.length - size)
      bytes.set(part, size)
      size += part.length
    }
    if (size === bytes.length) {
      await reader.cancel()
    }
  } catch (error) {
    if (compressedSize === undefined && /trailing bytes/i.test(String(error))) return null
    if (!size || !/incomplete data|unexpected end of file/i.test(String(error))) {
      throw error
    }
  } finally {
    reader.releaseLock()
  }
  return bytes.subarray(0, size)
}
async function inspect(
  raw: Uint8Array,
  url: string,
  { size, complete }: { size: number | undefined; complete: boolean },
  signal?: AbortSignal
) {
  const entry = inspectArchiveEntry(raw, complete ? { tailBuffer: raw } : undefined) ?? undefined
  if (complete || !size || entry?.archiveKind !== "zip" || entry.sizeStatus !== "estimated") return entry
  const start = Math.max(0, size - 128 * 1024)
  const deadline = createExternalReadSignal(signal)
  const response = await safeMediaFetch(url, {
    headers: getEmulationHeaders("bytes=" + String(start) + "-" + String(size - 1)),
    signal: deadline,
  })
  if (response.status !== 206 && (response.status !== 200 || start !== 0)) {
    await response.body?.cancel()
    return entry
  }
  const tailBuffer = await readResponseBodyWithinLimit(response, ARCHIVE_INITIAL_READ_BYTES, deadline)
  return tailBuffer ? (inspectArchiveEntry(raw, { tailBuffer }) ?? entry) : entry
}
const readFirstChunkWithTimeout = async (
  sourceReader: ReadableStreamDefaultReader<Uint8Array>,
  timeoutMs: number,
  signal: AbortSignal
) => {
  signal.throwIfAborted()
  const cancelled = Promise.withResolvers<never>()
  const abort = () => cancelled.reject(signal.reason)
  signal.addEventListener("abort", abort, { once: true })
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new AnalyzerReadTimeoutError())
    }, timeoutMs)
  })
  try {
    const { done, value } = await Promise.race([sourceReader.read(), timeoutPromise, cancelled.promise])
    return done ? null : value
  } finally {
    signal.removeEventListener("abort", abort)
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId)
    }
  }
}

async function initialSegment(
  url: string,
  limit: number,
  htmlMessage: string,
  drive: boolean,
  { signal, reportProgress: progress }: FetchOptions
) {
  const end = Math.max(0, limit - 1)
  for (let attempt = 0; ; attempt++) {
    const fallback = attempt === 2
    if (fallback) {
      await progress?.(
        "no_range_fallback_started",
        "Retrying Without Range",
        "The ranged reads timed out. Retrying without a Range header."
      )
    } else {
      await progress?.(
        "initial_fetch_started",
        "Requesting Initial Bytes",
        "Fetching the opening bytes of the container."
      )
    }
    const deadline = createExternalReadSignal(signal)
    const headers = getEmulationHeaders(fallback ? undefined : "bytes=0-" + String(end))
    const response = await safeMediaFetch(url, { headers, signal: deadline })
    const body: ReadableStream<Uint8Array> | null = response.body
    const reader = body?.getReader()
    try {
      if (response.status === 416 && !fallback && !/\/[1-9]\d*$/.test(response.headers.get("content-range") ?? "")) {
        throw new ValidationFailureError("The media source is empty.")
      }
      assertByteFetchStatus(response)
      if (fileLength(response) === 0) throw new ValidationFailureError("The media source is empty.")
      if (!reader) {
        throw new UpstreamFetchError("Failed to retrieve response body stream.")
      }
      if (response.headers.get("content-type")?.toLowerCase().includes("text/html")) {
        throw drive ? new RateLimitedError(htmlMessage) : new ValidationFailureError(htmlMessage)
      }
      const seek = response.status === 206
      const contentRange = response.headers.get("content-range")
      const opening = seek && contentRange ? /^bytes 0-(\d+)\/(\d+|\*)$/i.exec(contentRange) : null
      if (seek && contentRange && (!opening || Number(opening[1]) > end || Number(opening[1]) >= Number(opening[2]))) {
        throw new UpstreamFetchError("Unexpected range for the opening bytes.")
      }
      await progress?.(
        "waiting_for_first_byte",
        "Waiting for First Byte",
        "Waiting for the source to send media bytes.",
        disposition(response)
      )
      const firstChunk = await readFirstChunkWithTimeout(reader, fallback ? 25_000 : 15_000, deadline)
      if (firstChunk?.length) {
        await progress?.("first_byte_received", "First Bytes Received", "The source started sending media bytes.")
      }
      if (!seek) {
        await progress?.(
          "source_range_unsupported",
          "Source Ignored Range Requests",
          "Analysis will continue without remote seek reads."
        )
      }
      await progress?.("initial_segment_reading", "Reading Initial Segment", "Reading the opening bytes of the file.")
      const bytes = await readStreamBytesWithinLimit({
        reader,
        firstChunk,
        overflow: "truncate",
        signal: deadline,
        maxBytes: seek ? limit : NO_RANGE_FALLBACK_MAX_BYTES,
      })
      if (!bytes?.length) throw new ValidationFailureError("The media source is empty.")
      if (opening && bytes.length !== Number(opening[1]) + 1) {
        throw new UpstreamFetchError("The opening bytes did not match the requested range.")
      }
      return { response, seek, raw: bytes }
    } catch (error) {
      await reader?.cancel().catch(() => {
        /* Preserve the original read failure. */
      })
      signal?.throwIfAborted()
      if (!(error instanceof AnalyzerReadTimeoutError)) {
        throw getExternalReadError(error, deadline)
      }
      if (fallback) {
        throw new UpstreamFetchError("Fetch stream timed out after two ranged reads and a fallback.", error)
      }
    } finally {
      reader?.releaseLock()
    }
  }
}

export async function fetchMediaChunk(options: FetchOptions): Promise<MediaFetchResult> {
  const { initialUrl, reportProgress, signal, chunkSize } = options
  signal?.throwIfAborted()
  const source = resolveSource(initialUrl)
  if (source.status === "unsupported") {
    throw new ValidationFailureError(source.message)
  }
  const url = source.targetUrl
  const drive = source.provider === "google-drive"
  validateUrl(url)
  const name = extractFilenameFromUrl(url)
  const limit = Math.min(
    ARCHIVE_INITIAL_READ_BYTES,
    chunkSize ?? (isArchiveExtension(name) ? ARCHIVE_INITIAL_READ_BYTES : INITIAL_RANGE_BYTES)
  )
  const { raw, response, seek } = await initialSegment(url, limit, source.htmlResponseMessage, drive, options)
  const getName = disposition(response)
  const filename = getName ?? name
  const filenameSource: FilenameSource = getName ? "content-disposition-get" : "url"
  const fileSize = fileLength(response)
  const diagnostics: FetchDiagnostics = {}
  if (fileSize === undefined) diagnostics.fileSizeUnknown = true
  if (!seek) diagnostics.rangeUnsupported = true
  const byteSource = seek
    ? createRemoteByteSource({ url, initialBuffer: raw, fileSize, diagnostics, reportProgress, signal })
    : undefined
  const base = { filename, filenameSource, fileSize, diagnostics, buffer: raw }
  if (hasArchiveHeader(raw)) {
    const archive =
      byteSource && !chunkSize && raw.length === INITIAL_RANGE_BYTES
        ? await byteSource.readChunk(ARCHIVE_INITIAL_READ_BYTES, 0)
        : raw
    const archiveEntry = await inspect(
      archive,
      url,
      {
        size: seek ? fileSize : undefined,
        complete: archive.length === fileSize || (!seek && archive.length < NO_RANGE_FALLBACK_MAX_BYTES),
      },
      signal
    )
    if (archiveEntry) {
      const prefix = await readEntry(archive, archiveEntry)
      signal?.throwIfAborted()
      const verified = archiveEntry.sizeStatus === "verified" ? archiveEntry.uncompressedSize : undefined
      if (prefix && verified !== undefined && prefix.length < verified) {
        diagnostics.archiveEntryTruncated = true
      }
      return {
        ...base,
        archiveEntry,
        innerFilename: archiveEntry.name,
        fileSize: verified ?? fileSize,
        buffer: prefix?.length ? prefix : archive,
      }
    }
  }
  return { ...base, byteSource }
}
