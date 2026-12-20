export interface ReadStreamBytesWithinLimitOptions {
  readonly reader: ReadableStreamDefaultReader<Uint8Array>
  readonly maxBytes: number
  readonly overflow: "truncate" | "reject"
  readonly firstChunk?: Uint8Array | null
  readonly signal?: AbortSignal
}

export async function readStreamBytesWithinLimit({
  reader,
  maxBytes,
  overflow,
  firstChunk,
  signal,
}: ReadStreamBytesWithinLimitOptions): Promise<Uint8Array | null> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    throw new RangeError(
      "The maximum response size must be a non-negative integer."
    )
  }
  let chunk = firstChunk
  let size = 0
  let bytes = new Uint8Array(0)
  const abort = () => {
    void reader.cancel(signal?.reason).catch(() => {
      /* The abort reason takes precedence over a failed cancellation. */
    })
  }
  signal?.addEventListener("abort", abort, { once: true })
  try {
    if (signal?.aborted) {
      abort()
    }
    signal?.throwIfAborted()
    for (;;) {
      if (!chunk) {
        const result = await reader.read()
        signal?.throwIfAborted()
        if (result.done) {
          break
        }
        chunk = result.value
      }
      const length = Math.min(maxBytes - size, chunk.length)
      if (length < chunk.length && overflow === "reject") {
        await reader.cancel()
        return null
      }
      if (size + length > bytes.length) {
        const grown = new Uint8Array(
          Math.min(maxBytes, Math.max(size + length, bytes.length * 2))
        )
        grown.set(bytes)
        bytes = grown
      }
      bytes.set(chunk.subarray(0, length), size)
      size += length
      if (size === maxBytes && overflow === "truncate") {
        await reader.cancel()
        break
      }
      chunk = undefined
    }
    return bytes.subarray(0, size)
  } finally {
    signal?.removeEventListener("abort", abort)
  }
}

export async function readLines(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  onLine: (line: string) => void,
  maxBytes = 8 * 1024 * 1024
) {
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false })
  let pending = ""
  let length = 0
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) {
        break
      }
      const bytes = chunk.value
      let start = 0
      while (start < bytes.length) {
        const newline = bytes.indexOf(10, start)
        const end = newline < 0 ? bytes.length : newline
        length += end - start
        if (length > maxBytes) {
          throw new RangeError("Analysis response line exceeds the size limit.")
        }
        pending += decoder.decode(bytes.subarray(start, end), {
          stream: newline < 0,
        })
        if (newline < 0) {
          break
        }
        onLine(pending)
        pending = ""
        length = 0
        start = end + 1
      }
    }
    onLine(pending + decoder.decode())
  } catch (error) {
    await reader.cancel(error).catch(() => {
      /* Keep the original read or parse error. */
    })
    throw error
  } finally {
    reader.releaseLock()
  }
}

export type StreamEvent =
  | "progress"
  | "success"
  | "error"
  | "cancel"
  | "upstreamAbort"
  | "upstreamError"
export type StreamState = "open" | Exclude<StreamEvent, "progress">

export function advanceStream(state: StreamState, event: StreamEvent) {
  if (state !== "open") {
    return { state, emit: false, settle: false }
  }
  const next: StreamState = event === "progress" ? "open" : event
  return {
    state: next,
    emit: event === "progress" || event === "success" || event === "error",
    settle: next !== "open",
  }
}
