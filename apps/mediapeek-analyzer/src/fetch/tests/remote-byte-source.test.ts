import { beforeEach, describe, expect, it, vi } from "vitest"

import { UpstreamFetchError } from "../error-utils"
import { createRemoteByteSource } from "../remote-byte-source"
import type { safeMediaFetch } from "../safe-media-fetch.server"

const REMOTE_RANGE_CHUNK_SIZE = 256 * 1024

const mockedSafeMediaFetch = vi.fn<typeof safeMediaFetch>()

interface SeekFetchDiagnostics {
  seekFetchCount?: number
  seekBytesFetched?: number
}

const createDeferred = <Value>() => {
  let resolveDeferred: ((value: Value | PromiseLike<Value>) => void) | undefined

  const promise = new Promise<Value>((resolve) => {
    resolveDeferred = resolve
  })

  return {
    promise,
    resolve: (value: Value) => resolveDeferred?.(value),
  }
}

const mockRangeResponse = async (_input: string | URL, init?: RequestInit) => {
  const range = new Headers(init?.headers).get("range")
  const match = /^bytes=(\d+)-(\d+)$/.exec(range ?? "")

  if (!match) {
    throw new Error("Expected a byte range request.")
  }

  const start = Number(match[1])
  const end = Number(match[2])
  const body = new Uint8Array(end - start + 1)
  body.fill(start % 256)

  return new Response(body, { status: 206 })
}

describe("createRemoteByteSource", () => {
  beforeEach(() => {
    mockedSafeMediaFetch.mockReset()
    mockedSafeMediaFetch.mockImplementation(mockRangeResponse)
  })

  it("aligns remote spans to chunk boundaries", async () => {
    const initialBuffer = new Uint8Array(7)

    const remoteChunkStart =
      initialBuffer.byteLength + 2 * REMOTE_RANGE_CHUNK_SIZE

    const source = createRemoteByteSource(
      {
        url: "https://example.com/media.mp4",
        initialBuffer,
        fileSize: 10 * REMOTE_RANGE_CHUNK_SIZE,
        diagnostics: {},
      },
      { safeMediaFetch: mockedSafeMediaFetch }
    )

    await source.readChunk(3, remoteChunkStart + 9)

    expect(mockedSafeMediaFetch).toHaveBeenCalledTimes(1)
    const [, init] = mockedSafeMediaFetch.mock.calls[0] ?? []
    expect(new Headers(init?.headers).get("range")).toBe(
      `bytes=${String(remoteChunkStart)}-${String(remoteChunkStart + REMOTE_RANGE_CHUNK_SIZE - 1)}`
    )
  })

  it("evicts the least recently used cached chunk at the 8 MB cap", async () => {
    const initialBuffer = new Uint8Array(4)

    const diagnostics = {}

    const source = createRemoteByteSource(
      {
        url: "https://example.com/media.mp4",
        initialBuffer,
        fileSize: initialBuffer.byteLength + 33 * REMOTE_RANGE_CHUNK_SIZE,
        diagnostics,
      },
      { safeMediaFetch: mockedSafeMediaFetch }
    )

    const initialChunkReads = Array.from({ length: 32 }).reduce<Promise<void>>(
      (previousRead, _unused, chunkIndex) =>
        previousRead.then(() =>
          source
            .readChunk(
              1,
              initialBuffer.byteLength +
                chunkIndex * REMOTE_RANGE_CHUNK_SIZE +
                1
            )
            .then(() => undefined)
        ),
      Promise.resolve()
    )

    await initialChunkReads

    await source.readChunk(1, initialBuffer.byteLength + 1)
    await source.readChunk(
      1,
      initialBuffer.byteLength + 32 * REMOTE_RANGE_CHUNK_SIZE + 1
    )
    await source.readChunk(1, initialBuffer.byteLength + 1)

    expect(mockedSafeMediaFetch).toHaveBeenCalledTimes(33)

    await source.readChunk(
      1,
      initialBuffer.byteLength + REMOTE_RANGE_CHUNK_SIZE + 1
    )

    expect(mockedSafeMediaFetch).toHaveBeenCalledTimes(34)
  })

  it("accounts for remote seek requests and bytes", async () => {
    const diagnostics = {} satisfies SeekFetchDiagnostics

    const source = createRemoteByteSource(
      {
        url: "https://example.com/media.mp4",
        initialBuffer: new Uint8Array(4),
        fileSize: 20,
        diagnostics,
      },
      { safeMediaFetch: mockedSafeMediaFetch }
    )

    await source.readChunk(5, 10)

    expect(diagnostics).toEqual({ seekFetchCount: 1, seekBytesFetched: 16 })
  })

  it.each([
    {
      name: "accepts the requested Content-Range",
      contentRange: "bytes 500-1999/2000",
      shouldReject: false,
    },
    {
      name: "rejects a shifted Content-Range",
      contentRange: "bytes 0-499/2000",
      shouldReject: true,
    },
    {
      name: "accepts a missing Content-Range",
      contentRange: null,
      shouldReject: false,
    },
  ])("$name", async ({ contentRange, shouldReject }) => {
    mockedSafeMediaFetch.mockImplementation(
      async () =>
        new Response(new Uint8Array(1500), {
          status: 206,
          headers:
            contentRange === null
              ? undefined
              : { "content-range": contentRange },
        })
    )

    const source = createRemoteByteSource(
      {
        url: "https://example.com/media.mp4",
        initialBuffer: new Uint8Array(500),
        fileSize: 2000,
        diagnostics: {},
      },
      { safeMediaFetch: mockedSafeMediaFetch }
    )

    if (shouldReject) {
      await expect(source.readChunk(1, 500)).rejects.toBeInstanceOf(
        UpstreamFetchError
      )
      expect(mockedSafeMediaFetch).toHaveBeenCalledTimes(1)
      mockedSafeMediaFetch.mockImplementation(
        async () => new Response(new Uint8Array(1500), { status: 206 })
      )
      await expect(source.readChunk(1, 500)).resolves.toHaveLength(1)
      expect(mockedSafeMediaFetch).toHaveBeenCalledTimes(2)

      return
    }

    await expect(source.readChunk(1, 500)).resolves.toHaveLength(1)
  })

  it("rejects a short non-final 206 response without caching it", async () => {
    mockedSafeMediaFetch.mockImplementation(
      async () => new Response(new Uint8Array(4), { status: 206 })
    )

    const source = createRemoteByteSource(
      {
        url: "https://example.com/media.mp4",
        initialBuffer: new Uint8Array(500),
        fileSize: 500 + 2 * REMOTE_RANGE_CHUNK_SIZE,
        diagnostics: {},
      },
      { safeMediaFetch: mockedSafeMediaFetch }
    )

    await expect(source.readChunk(1, 500)).rejects.toBeInstanceOf(
      UpstreamFetchError
    )
    expect(mockedSafeMediaFetch).toHaveBeenCalledTimes(1)

    mockedSafeMediaFetch.mockImplementation(
      async () =>
        new Response(new Uint8Array(REMOTE_RANGE_CHUNK_SIZE), {
          status: 206,
        })
    )
    await expect(source.readChunk(1, 500)).resolves.toHaveLength(1)
    expect(mockedSafeMediaFetch).toHaveBeenCalledTimes(2)
  })

  it("rejects a truncated final 206 response", async () => {
    mockedSafeMediaFetch.mockImplementation(
      async () => new Response(new Uint8Array(9), { status: 206 })
    )

    const source = createRemoteByteSource(
      {
        url: "https://example.com/media.mp4",
        initialBuffer: new Uint8Array(500),
        fileSize: 510,
        diagnostics: {},
      },
      { safeMediaFetch: mockedSafeMediaFetch }
    )

    await expect(source.readChunk(1, 500)).rejects.toThrow(UpstreamFetchError)
  })

  it("propagates cancellation to an active range request", async () => {
    const controller = new AbortController()
    const abortError = new Error("The read was cancelled.")
    const fetchStarted = createDeferred<AbortSignal>()

    mockedSafeMediaFetch.mockImplementation((_input, init) => {
      const signal = init?.signal

      if (!signal) {
        throw new Error("Expected a cancellation signal.")
      }

      fetchStarted.resolve(signal)

      return new Promise<Response>((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        })
      })
    })

    const source = createRemoteByteSource(
      {
        url: "https://example.com/media.mp4",
        initialBuffer: new Uint8Array(4),
        fileSize: 20,
        diagnostics: {},
        signal: controller.signal,
      },
      { safeMediaFetch: mockedSafeMediaFetch }
    )

    const read = source.readChunk(1, 10)
    const requestSignal = await fetchStarted.promise

    expect(requestSignal.aborted).toBe(false)
    controller.abort(abortError)

    await expect(read).rejects.toBe(abortError)
  })
})

import fc from "fast-check"
it("matches a byte array across prefix and random seek reads", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.uint8Array({ minLength: 2, maxLength: 256 }),
      fc.array(fc.tuple(fc.nat(300), fc.nat(300))),
      async (bytes, reads) => {
        const source = createRemoteByteSource(
          {
            url: "https://example.com/file",
            initialBuffer: bytes.slice(0, 1),
            fileSize: bytes.length,
            diagnostics: {},
          },
          {
            safeMediaFetch: async () =>
              new Response(bytes.slice(1), { status: 206 }),
          }
        )
        for (const [size, offset] of reads) {
          expect(await source.readChunk(size, offset)).toEqual(
            bytes.slice(offset, offset + size)
          )
        }
      }
    ),
    { seed: 24 }
  )
})
