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
  const range = response.headers.get("content-range")
  const length =
    range?.match(/\/(\d+)$/)?.[1] ?? (response.status === 206 ? null : response.headers.get("content-length"))
  if (!length || !/^\d+$/.test(length)) return undefined
  const bytes = Number(length)
  return Number.isSafeInteger(bytes) ? bytes : undefined
}
function disposition(response: Response) {
  return parseContentDispositionFilename(response.headers.get("content-disposition"))
}
async function probe(url: string, signal?: AbortSignal) {
  const response = await safeMediaFetch(url, {
    method: "HEAD",
    headers: getEmulationHeaders(),
    signal: createExternalReadSignal(signal),
  })
  await response.body?.cancel()
  const headers =
    response.status === 405
      ? await safeMediaFetch(url, {
          headers: getEmulationHeaders("bytes=0-0"),
          signal: createExternalReadSignal(signal),
        })
      : response
  if (headers !== response) {
    await headers.body?.cancel()
  }
  if (headers.status === 404) {
    throw new ValidationFailureError("Media file not found. Check the URL.")
  }
  if (headers.status === 403) {
    throw new ValidationFailureError("Access denied. The link may have expired or requires authentication.")
  }
  if (!headers.ok) {
    throw new UpstreamFetchError("Unable to access file (HTTP " + String(headers.status) + ").")
  }
  return headers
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
    if (!size || !/incomplete data|unexpected end of file/i.test(String(error))) {
      throw error
    }
  } finally {
    reader.releaseLock()
  }
  return bytes.subarray(0, size)
}
async function inspect(raw: Uint8Array, url: string, size: number | undefined, signal?: AbortSignal) {
  const entry = inspectArchiveEntry(raw) ?? undefined
  if (!size || entry?.archiveKind !== "zip" || entry.sizeStatus !== "estimated") return entry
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
const readFirstChunkWithTimeout = async (sourceReader: ReadableStreamDefaultReader<Uint8Array>, timeoutMs: number) => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new AnalyzerReadTimeoutError())
    }, timeoutMs)
  })
  try {
    const { done, value } = await Promise.race([sourceReader.read(), timeoutPromise])
    return done ? null : value
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId)
    }
  }
}

async function initialSegment(
  url: string,
  size: number | undefined,
  limit: number,
  htmlMessage: string,
  drive: boolean,
  { signal, reportProgress: progress }: FetchOptions
) {
  const end = Math.max(0, Math.min(limit, size ?? limit) - 1)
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
      if (response.status === 416 && size === 0) {
        throw new ValidationFailureError("The media source is empty.")
      }
      assertByteFetchStatus(response)
      if (!reader) {
        throw new UpstreamFetchError("Failed to retrieve response body stream.")
      }
      if (response.headers.get("content-type")?.toLowerCase().includes("text/html")) {
        throw drive ? new RateLimitedError(htmlMessage) : new ValidationFailureError(htmlMessage)
      }
      const seek = response.status === 206 || response.headers.has("content-range")
      const contentRange = response.headers.get("content-range")
      if (response.status === 206 && contentRange && !/^bytes 0-\d+\/(?:\d+|\*)$/i.test(contentRange)) {
        throw new UpstreamFetchError("Unexpected range for the opening bytes.")
      }
      await progress?.(
        "waiting_for_first_byte",
        "Waiting for First Byte",
        "Waiting for the source to send media bytes."
      )
      const firstChunk = await readFirstChunkWithTimeout(reader, fallback ? 25_000 : 15_000)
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
      return { response, seek, raw: bytes ?? new Uint8Array(0) }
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
  await reportProgress?.("source_probe_started", "Checking Source Headers", "Inspecting the source response.")
  const head = await probe(url, signal)
  await reportProgress?.("source_probe_completed", "Source Probe Complete", "Requesting the initial media bytes.")
  const headName = disposition(head)
  const name = headName ?? extractFilenameFromUrl(url)
  const limit = Math.min(
    ARCHIVE_INITIAL_READ_BYTES,
    chunkSize ?? (isArchiveExtension(name) ? ARCHIVE_INITIAL_READ_BYTES : INITIAL_RANGE_BYTES)
  )
  const size = fileLength(head)
  const { raw, response, seek } = await initialSegment(url, size, limit, source.htmlResponseMessage, drive, options)
  const getName = disposition(response)
  const filename = headName ?? getName ?? name
  const filenameSource: FilenameSource = headName
    ? "content-disposition-head"
    : getName
      ? "content-disposition-get"
      : "url"
  const fileSize = fileLength(response) ?? size
  const diagnostics: FetchDiagnostics = fileSize === undefined ? { fileSizeUnknown: true } : {}
  const byteSource = seek
    ? createRemoteByteSource({ url, initialBuffer: raw, fileSize, diagnostics, reportProgress, signal })
    : undefined
  const base = { filename, filenameSource, fileSize, diagnostics, buffer: raw }
  if (hasArchiveHeader(raw)) {
    const archive =
      byteSource && !chunkSize && raw.length === INITIAL_RANGE_BYTES
        ? await byteSource.readChunk(ARCHIVE_INITIAL_READ_BYTES, 0)
        : raw
    const archiveEntry = await inspect(archive, url, seek ? fileSize : undefined, signal)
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
