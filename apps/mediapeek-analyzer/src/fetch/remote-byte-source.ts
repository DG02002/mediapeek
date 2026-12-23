import type { AnalyzeProgressReporter } from "@mediapeek/shared/analyze-progress"
import { readStreamBytesWithinLimit } from "@mediapeek/shared/contracts/stream"

import {
  isAnalyzerFailure,
  RateLimitedError,
  READ_LIMIT,
  ReadBudgetExceededError,
  SOURCE_STOPPED,
  SOURCE_TOO_SLOW,
  SOURCE_UNREACHABLE,
  SOURCE_WRONG_BYTES,
  SourceUnavailableError,
  UpstreamFetchError,
  ValidationFailureError,
} from "./error-utils"
import { safeMediaFetch } from "./safe-media-fetch.server"
import { getEmulationHeaders } from "./server-utils"

const EXTERNAL_READ_TIMEOUT_MS = 30_000
export const ARCHIVE_INITIAL_READ_BYTES = 2 * 1024 * 1024
const REMOTE_RANGE_CHUNK_SIZE = 256 * 1024
const REMOTE_RANGE_FETCH_LIMIT = 8 * 1024 * 1024
const READ_AHEAD_GROWTH = 4
const MAX_TOTAL_FETCH_BYTES = 12 * 1024 * 1024
const REMOTE_RANGE_CACHE_LIMIT = 8 * 1024 * 1024
export interface MediaByteSource {
  initialBuffer: Uint8Array
  readChunk: (size: number, offset: number, signal?: AbortSignal) => Promise<Uint8Array>
}

interface RemoteByteSourceDiagnostics {
  seekFetchCount?: number
  seekBytesFetched?: number
}

interface RemoteByteSourceDependencies {
  safeMediaFetch: typeof safeMediaFetch
}

export const createExternalReadSignal = (signal?: AbortSignal) => {
  const timeoutSignal = AbortSignal.timeout(EXTERNAL_READ_TIMEOUT_MS)
  return signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal
}

export const getExternalReadError = (cause: unknown, signal?: AbortSignal) => {
  if (!signal?.aborted) return isAnalyzerFailure(cause) ? cause : new UpstreamFetchError(SOURCE_STOPPED, cause)
  if (signal.reason instanceof Error && signal.reason.name === "TimeoutError") {
    return new SourceUnavailableError(SOURCE_TOO_SLOW, cause)
  }
  const reason: unknown = signal.reason
  return reason ?? cause
}

export const readResponseBodyWithinLimit = async (
  response: Response,
  maxBytes: number,
  signal?: AbortSignal
): Promise<Uint8Array | null> => {
  const body: ReadableStream<Uint8Array> | null = response.body
  const reader = body?.getReader()
  if (!reader) return new Uint8Array(0)
  try {
    return await readStreamBytesWithinLimit({ reader, maxBytes, overflow: "reject", signal })
  } catch (error) {
    throw getExternalReadError(error, signal)
  } finally {
    reader.releaseLock()
  }
}

const readRemoteSpanBody = async (response: Response, signal: AbortSignal, limit: number): Promise<Uint8Array> => {
  const body = await readResponseBodyWithinLimit(response, limit, signal)
  if (body === null) {
    throw new UpstreamFetchError(SOURCE_WRONG_BYTES)
  }
  return body
}

export const assertByteFetchStatus = (res: Response) => {
  const { status } = res
  if (status === 200 || status === 206) return
  if (status === 404 || status === 410) {
    throw new ValidationFailureError(
      `There is no file at this link. Its server says the file doesn’t exist (error ${String(status)}). Check the link, or get a new one.`
    )
  }
  if (status === 401) {
    throw new ValidationFailureError(
      "This file is private. Its server asks for a login (error 401), and MediaPeek can’t log in. Use a public link."
    )
  }
  if (status === 403) {
    throw new ValidationFailureError(
      "The file’s server refused to share this file (error 403). The link may have expired, or the server may block tools like MediaPeek. Get a new link, or use a different one."
    )
  }
  if (status === 429) {
    throw new RateLimitedError(
      "The file’s server is getting too many requests (error 429). Wait a few minutes, then try again."
    )
  }
  // Cloudflare answers with these itself when it can't reach the source or trust its certificate.
  if ([521, 522, 523, 530].includes(status)) throw new SourceUnavailableError(SOURCE_UNREACHABLE)
  if (status === 525 || status === 526) {
    throw new SourceUnavailableError(
      "The security certificate of the website in this link isn’t valid, so MediaPeek can’t open it. Only the website’s owner can fix this. Use a different link."
    )
  }
  if (status >= 500) {
    throw new UpstreamFetchError(
      `The file’s server has a problem (error ${String(status)}), so MediaPeek can’t read the file. Try again later, or use a different link.`
    )
  }
  throw new ValidationFailureError(
    `The file’s server didn’t accept this link (error ${String(status)}). Check the link, or get a new one.`
  )
}

type RemoteByteSourceOptions = {
  url: string
  initialBuffer: Uint8Array
  fileSize?: number
  diagnostics: RemoteByteSourceDiagnostics
  reportProgress?: AnalyzeProgressReporter
  signal?: AbortSignal
}

export interface RangeCache {
  readonly chunks: ReadonlyMap<number, Uint8Array>
  readonly bytes: number
  readonly remaining: number
}

export function updateRangeCache(
  cache: RangeCache,
  key: number,
  incoming?: Uint8Array,
  capacity = REMOTE_RANGE_CACHE_LIMIT
): RangeCache {
  const previous = cache.chunks.get(key)
  const value = incoming ?? previous
  if (!value) return cache
  const remaining = cache.remaining - (incoming?.length ?? 0)
  if (remaining < 0) {
    throw new ReadBudgetExceededError(READ_LIMIT)
  }
  const chunks = new Map(cache.chunks)
  chunks.delete(key)
  chunks.set(key, value)
  let bytes = cache.bytes + value.length - (previous?.length ?? 0)
  for (const [oldest, chunk] of chunks) {
    if (bytes <= capacity) break
    chunks.delete(oldest)
    bytes -= chunk.length
  }
  return { chunks, bytes, remaining }
}

const storeRemoteSpanChunks = (options: {
  body: Uint8Array
  responseStart: number
  spanStart: number
  spanEnd: number
  setChunk: (chunkStart: number, bytes: Uint8Array) => void
}) => {
  for (let chunkStart = options.spanStart; chunkStart < options.spanEnd; chunkStart += REMOTE_RANGE_CHUNK_SIZE) {
    const sliceStart = chunkStart - options.responseStart
    if (sliceStart < 0 || sliceStart >= options.body.byteLength) break
    const sliceEnd = Math.min(sliceStart + REMOTE_RANGE_CHUNK_SIZE, options.body.byteLength)
    const chunkBytes = options.body.slice(sliceStart, sliceEnd)
    if (chunkBytes.byteLength === 0) break
    options.setChunk(chunkStart, chunkBytes)
  }
}

const assertRemoteSpanResponse = (options: {
  response: Response
  body: Uint8Array
  spanStart: number
  spanEnd: number
  fileSize?: number
}) => {
  if (options.response.status !== 206) return
  const contentRange = options.response.headers.get("content-range")
  if (contentRange !== null) {
    const match = /^bytes (\d+)-(\d+)\/(\d+|\*)$/i.exec(contentRange)
    if (
      !match ||
      Number(match[1]) !== options.spanStart ||
      Number(match[2]) + 1 !== options.spanStart + options.body.length ||
      (options.fileSize !== undefined && match[3] !== "*" && Number(match[3]) !== options.fileSize)
    ) {
      throw new UpstreamFetchError(SOURCE_WRONG_BYTES)
    }
  }
  if (options.fileSize !== undefined && options.body.byteLength < options.spanEnd - options.spanStart) {
    throw new UpstreamFetchError(SOURCE_WRONG_BYTES)
  }
}

export const createRemoteByteSource = (
  options: RemoteByteSourceOptions,
  dependencies: RemoteByteSourceDependencies = { safeMediaFetch }
): MediaByteSource => {
  const { url, initialBuffer, fileSize, diagnostics, reportProgress, signal: sourceSignal } = options
  let cache: RangeCache = { chunks: new Map(), bytes: 0, remaining: MAX_TOTAL_FETCH_BYTES - initialBuffer.length }
  const remoteBaseOffset = initialBuffer.byteLength
  let didReportRemoteSeekFetch = false
  let lastSpan = { end: remoteBaseOffset, size: REMOTE_RANGE_CHUNK_SIZE }
  const getRemoteChunkStart = (offset: number) => {
    const delta = offset - remoteBaseOffset
    return remoteBaseOffset + Math.floor(delta / REMOTE_RANGE_CHUNK_SIZE) * REMOTE_RANGE_CHUNK_SIZE
  }
  const getRemoteSpanEnd = (chunkStart: number, requestedEnd: number) => {
    // MediaInfo often walks forward in small steps. Growing each request keeps slow sources from adding a wait per step.
    const readAhead = chunkStart === lastSpan.end ? lastSpan.size * READ_AHEAD_GROWTH : REMOTE_RANGE_CHUNK_SIZE
    const desiredEnd = Math.max(chunkStart + readAhead, requestedEnd)
    const affordable = Math.floor(cache.remaining / REMOTE_RANGE_CHUNK_SIZE) * REMOTE_RANGE_CHUNK_SIZE
    const limit = Math.max(REMOTE_RANGE_CHUNK_SIZE, Math.min(REMOTE_RANGE_FETCH_LIMIT, affordable))
    const boundedEnd = Math.min(desiredEnd, chunkStart + limit)
    return fileSize === undefined ? boundedEnd : Math.min(fileSize, boundedEnd)
  }
  const setChunk = (key: number, bytes: Uint8Array) => {
    cache = updateRangeCache(cache, key, bytes)
  }
  const fetchRemoteSpan = async (offset: number, requestedEnd: number, signal?: AbortSignal) => {
    signal?.throwIfAborted()
    const spanStart = getRemoteChunkStart(offset)
    const spanEnd = getRemoteSpanEnd(spanStart, requestedEnd)
    if (spanEnd <= spanStart) return
    if (spanEnd - spanStart > cache.remaining) {
      throw new ReadBudgetExceededError(READ_LIMIT)
    }
    if (!didReportRemoteSeekFetch) {
      didReportRemoteSeekFetch = true
      await reportProgress?.(
        "remote_seek_fetch_started",
        "Requesting Additional Bytes",
        "The analyzer requested more bytes from the source to inspect later parts of the container."
      )
    }
    const readSignal = createExternalReadSignal(signal)
    const response = await dependencies.safeMediaFetch(url, {
      headers: getEmulationHeaders("bytes=" + String(spanStart) + "-" + String(spanEnd - 1)),
      signal: readSignal,
    })
    if (response.status !== 206) {
      await response.body?.cancel()
      assertByteFetchStatus(response)
      throw new UpstreamFetchError(SOURCE_WRONG_BYTES)
    }
    const body = await readRemoteSpanBody(response, readSignal, spanEnd - spanStart)
    assertRemoteSpanResponse({ body, fileSize, response, spanEnd, spanStart })
    diagnostics.seekFetchCount = (diagnostics.seekFetchCount ?? 0) + 1
    diagnostics.seekBytesFetched = (diagnostics.seekBytesFetched ?? 0) + body.byteLength
    storeRemoteSpanChunks({ body, responseStart: spanStart, spanStart, spanEnd, setChunk })
    lastSpan = { end: spanEnd, size: spanEnd - spanStart }
  }
  return {
    initialBuffer,
    async readChunk(size: number, offset: number, signal = sourceSignal) {
      signal?.throwIfAborted()
      if (size <= 0 || offset < 0) return new Uint8Array(0)
      const requestedEnd = fileSize === undefined ? offset + size : Math.min(fileSize, offset + size)
      if (requestedEnd <= offset) return new Uint8Array(0)
      if (requestedEnd <= initialBuffer.byteLength) return initialBuffer.subarray(offset, requestedEnd)
      if (!Number.isSafeInteger(requestedEnd) || requestedEnd - offset > MAX_TOTAL_FETCH_BYTES) {
        throw new UpstreamFetchError(READ_LIMIT)
      }
      const result = new Uint8Array(requestedEnd - offset)
      let cursor = offset
      while (cursor < requestedEnd) {
        signal?.throwIfAborted()
        const prefix = cursor < remoteBaseOffset
        const key = prefix ? 0 : getRemoteChunkStart(cursor)
        if (!prefix) {
          if (!cache.chunks.has(key)) {
            await fetchRemoteSpan(cursor, requestedEnd, signal)
          } else {
            cache = updateRangeCache(cache, key)
          }
        }
        const bytes = prefix ? initialBuffer : cache.chunks.get(key)
        if (!bytes || cursor - key >= bytes.length) break
        const part = bytes.subarray(cursor - key, requestedEnd - key)
        result.set(part, cursor - offset)
        cursor += part.length
      }
      return result.subarray(0, cursor - offset)
    },
  }
}
