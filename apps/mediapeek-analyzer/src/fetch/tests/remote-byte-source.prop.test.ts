import type { AsyncCommand } from "fast-check"
import {
  assert as assertProperty,
  asyncModelRun,
  asyncProperty,
  commands as generateCommands,
  nat,
  uint8Array,
  tuple,
} from "fast-check"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { ReadBudgetExceededError, UpstreamFetchError, ValidationFailureError } from "../error-utils"
import { fetchMediaChunk } from "../media-fetch.server"
import { createRemoteByteSource } from "../remote-byte-source"
import { ARCHIVE_INITIAL_READ_BYTES } from "../remote-byte-source"
import type { safeMediaFetch } from "../safe-media-fetch.server"

const createOversizedResponseBody = () => {
  const cancel = vi.fn()

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(10 * 1024 * 1024 + 1))
    },
    cancel,
  })

  return { body, cancel }
}

const createZipDirectoryHeader = () => {
  const name = new TextEncoder().encode("Folder/")
  const header = new Uint8Array(30 + name.length)
  const view = new DataView(header.buffer)

  view.setUint32(0, 0x04_03_4b_50, true)
  view.setUint16(4, 20, true)
  view.setUint16(8, 0, true)
  view.setUint32(18, 0, true)
  view.setUint32(22, 0, true)
  view.setUint16(26, name.length, true)
  view.setUint16(28, 0, true)
  header.set(name, 30)

  return header
}

const createZipFileHeader = (dataDescriptor = false) => {
  const name = new TextEncoder().encode("Folder/inner-video.mkv")
  const header = new Uint8Array(30 + name.length + 4)
  const view = new DataView(header.buffer)

  view.setUint32(0, 0x04_03_4b_50, true)
  view.setUint16(4, 20, true)
  view.setUint16(6, dataDescriptor ? 0x08 : 0, true)
  view.setUint16(8, 0, true)
  view.setUint32(18, dataDescriptor ? 0 : 4, true)
  view.setUint32(22, dataDescriptor ? 0 : 4, true)
  view.setUint16(26, name.length, true)
  view.setUint16(28, 0, true)
  header.set(name, 30)
  header.set(new Uint8Array([0xaa, 0xbb, 0xcc, 0xdd]), 30 + name.length)

  return header
}

const createZipPrefixWithFileSize = (fileSize: number, prefixSize: number) => {
  const name = new TextEncoder().encode("Folder/inner-video.mkv")
  const dataOffset = 30 + name.byteLength
  const prefix = new Uint8Array(prefixSize)
  const view = new DataView(prefix.buffer)

  view.setUint32(0, 0x04_03_4b_50, true)
  view.setUint16(4, 20, true)
  view.setUint16(8, 0, true)
  view.setUint32(18, fileSize, true)
  view.setUint32(22, fileSize, true)
  view.setUint16(26, name.byteLength, true)
  prefix.set(name, 30)
  prefix.fill(0xaa, dataOffset)

  return prefix
}

const createMockZipWithDirectory = (): Uint8Array => {
  const directoryHeader = createZipDirectoryHeader()
  const fileHeader = createZipFileHeader()
  const buffer = new Uint8Array(directoryHeader.length + fileHeader.length)

  buffer.set(directoryHeader, 0)
  buffer.set(fileHeader, directoryHeader.length)

  return buffer
}

const initialUrl = "https://example.com/video.mp4"
const range = (body: Uint8Array, total: number, start = 0) =>
  new Response(body.slice(), {
    status: 206,
    headers: {
      "content-range": "bytes " + String(start) + "-" + String(start + body.length - 1) + "/" + String(total),
    },
  })
afterEach(() => vi.restoreAllMocks())

it("gets metadata and the opening bytes with one ranged GET", async () => {
  const response = range(new Uint8Array(4), 4_373_212_360)
  response.headers.set("content-disposition", 'attachment; filename="movie.mkv"')
  const mock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(response)
  const reportProgress = vi.fn()
  expect(await fetchMediaChunk({ initialUrl, reportProgress })).toMatchObject({
    fileSize: 4_373_212_360,
    filename: "movie.mkv",
    filenameSource: "content-disposition-get",
  })
  expect(reportProgress).toHaveBeenCalledWith(
    "waiting_for_first_byte",
    expect.any(String),
    expect.any(String),
    "movie.mkv"
  )
  expect(mock).toHaveBeenCalledOnce()
  expect(mock.mock.calls[0][1]?.method ?? "GET").toBe("GET")
  expect(new Headers(mock.mock.calls[0][1]?.headers).get("range")).toBe("bytes=0-524287")
})
it("handles missing length and ignored ranges", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(new Uint8Array(4)))
  const result = await fetchMediaChunk({ initialUrl })
  expect(result.diagnostics.fileSizeUnknown).toBe(true)
  expect(result.byteSource).toBeUndefined()
})
it("never requests a negative range for an empty source", async () => {
  const mock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 416 }))
  await expect(fetchMediaChunk({ initialUrl })).rejects.toBeInstanceOf(ValidationFailureError)
  expect(new Headers(mock.mock.calls[0][1]?.headers).get("range")).toMatch(/^bytes=0-\d+$/)
})
it("cancels HTML without reading its body", async () => {
  const cancel = vi.fn()
  const pull = vi.fn()
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    new Response(new ReadableStream({ cancel, pull }, { highWaterMark: 0 }), {
      headers: { "content-type": "text/html" },
    })
  )
  await expect(fetchMediaChunk({ initialUrl })).rejects.toBeInstanceOf(ValidationFailureError)
  expect(cancel).toHaveBeenCalledOnce()
  expect(pull).not.toHaveBeenCalled()
})
it("bounds an ignored range at 4 MiB even if a 200 response includes Content-Range", async () => {
  const bytes = 5 * 1024 * 1024
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    new Response(new Uint8Array(bytes), {
      headers: { "content-range": "bytes 0-9/10", "content-length": String(bytes) },
    })
  )
  const result = await fetchMediaChunk({ initialUrl })
  expect(result.buffer.byteLength).toBe(4 * 1024 * 1024)
  expect(result.fileSize).toBe(bytes)
  expect(result.diagnostics.rangeUnsupported).toBe(true)
  expect(result.byteSource).toBeUndefined()
})
it("distinguishes stored ZIP contents from a truncated prefix", async () => {
  const size = ARCHIVE_INITIAL_READ_BYTES + 100
  const prefix = createZipPrefixWithFileSize(size, ARCHIVE_INITIAL_READ_BYTES)
  const offset = 30 + "Folder/inner-video.mkv".length
  const file = createMockZipWithDirectory()
  const archive = { initialUrl: "https://example.com/archive.zip" }
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(range(file, file.length))
    .mockResolvedValueOnce(range(prefix, size + offset))
  const complete = await fetchMediaChunk(archive)
  expect([...complete.buffer]).toEqual([170, 187, 204, 221])
  expect(complete.archiveEntry).toMatchObject({
    name: "Folder/inner-video.mkv",
    sizeStatus: "verified",
    sizeSource: "zip-local-header",
  })
  const partial = await fetchMediaChunk(archive)
  expect(partial.archiveEntry?.uncompressedSize).toBe(size)
  expect(partial.diagnostics.archiveEntryTruncated).toBe(true)
  expect(partial.buffer.length).toBe(ARCHIVE_INITIAL_READ_BYTES - offset)
})
it.each([true, false])("cancels oversized reads, estimating only archive tails (archive %s)", async (archive) => {
  const oversized = createOversizedResponseBody()
  const prefix = archive ? createZipFileHeader(true) : new Uint8Array(10)
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(range(prefix, 999))
    .mockResolvedValueOnce(new Response(oversized.body, { status: 206 }))
  const result = await fetchMediaChunk({ initialUrl: archive ? "https://example.com/archive.zip" : initialUrl })
  if (archive) {
    expect(result.archiveEntry?.sizeStatus).toBe("estimated")
  } else {
    await expect(result.byteSource?.readChunk(4, 20)).rejects.toBeInstanceOf(UpstreamFetchError)
  }
  expect(oversized.cancel).toHaveBeenCalledOnce()
})
it("serves exact bytes from cached aligned spans and records only remote misses", async () => {
  const bytes = Uint8Array.from({ length: 30 }, (_, index) => index)
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(range(bytes.slice(0, 10), 30))
    .mockResolvedValueOnce(range(bytes.slice(10), 30, 10))
  const result = await fetchMediaChunk({ initialUrl })
  for (const offset of [2, 8, 20, 24]) {
    expect(await result.byteSource?.readChunk(4, offset)).toEqual(bytes.slice(offset, offset + 4))
  }
  expect(mock).toHaveBeenCalledTimes(2)
  expect(result.diagnostics).toMatchObject({ seekFetchCount: 1, seekBytesFetched: 20 })
})
it("enforces the seek deadline", async () => {
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(range(new Uint8Array(10), 30))
    .mockResolvedValueOnce(range(new Uint8Array(20), 30, 10))
  const result = await fetchMediaChunk({ initialUrl })
  vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort(new DOMException("Timeout", "TimeoutError")))
  await expect(result.byteSource?.readChunk(4, 20)).rejects.toBeInstanceOf(UpstreamFetchError)
})
const REMOTE_RANGE_CHUNK_SIZE = 256 * 1024

const mockedSafeMediaFetch = vi.fn<typeof safeMediaFetch>()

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

const sourceFor = (fileSize: number, signal?: AbortSignal) =>
  createRemoteByteSource(
    { url: initialUrl, initialBuffer: new Uint8Array(4), fileSize, diagnostics: {}, signal },
    { safeMediaFetch: mockedSafeMediaFetch }
  )
beforeEach(() => {
  mockedSafeMediaFetch.mockReset().mockImplementation(mockRangeResponse)
})
it("evicts the least recently used remote span at 8 MB", async () => {
  const source = sourceFor(4 + 67 * REMOTE_RANGE_CHUNK_SIZE)
  const read = (index: number) => source.readChunk(1, 5 + (2 * index + 1) * REMOTE_RANGE_CHUNK_SIZE)
  for (let index = 0; index < 32; index++) {
    await read(index)
  }
  await read(0)
  await read(32)
  await read(0)
  expect(mockedSafeMediaFetch).toHaveBeenCalledTimes(33)
  await read(1)
  expect(mockedSafeMediaFetch).toHaveBeenCalledTimes(34)
})
it.each([20, 500_000])("rejects shifted and truncated ranges without caching (size %i)", async (size) => {
  const source = sourceFor(size)
  mockedSafeMediaFetch
    .mockResolvedValueOnce(range(new Uint8Array(1), size, 4))
    .mockResolvedValueOnce(range(new Uint8Array(Math.min(size - 4, REMOTE_RANGE_CHUNK_SIZE)), size, 3))
  for (let attempt = 0; attempt < 2; attempt++) {
    await expect(source.readChunk(1, 5)).rejects.toBeInstanceOf(UpstreamFetchError)
  }
  await expect(source.readChunk(1, 5)).resolves.toHaveLength(1)
  expect(mockedSafeMediaFetch).toHaveBeenCalledTimes(3)
})
const requestedRanges = () =>
  mockedSafeMediaFetch.mock.calls.map(([, init]) => new Headers(init?.headers).get("range") ?? "")
it("grows forward reads and stops at the download limit", async () => {
  const limit = 12 * 1024 * 1024
  const source = sourceFor(limit * 2)
  let offset = 4
  await expect(
    (async () => {
      for (;;) offset += (await source.readChunk(REMOTE_RANGE_CHUNK_SIZE, offset)).length
    })()
  ).rejects.toBeInstanceOf(ReadBudgetExceededError)
  expect(offset).toBe(limit - REMOTE_RANGE_CHUNK_SIZE + 4)
  expect(requestedRanges()).toEqual(["bytes=4-1048579", "bytes=1048580-5242883", "bytes=5242884-12320771"])
})
it("keeps isolated seeks small", async () => {
  const source = sourceFor(100 * 1024 * 1024)
  await source.readChunk(1, 4 + 40 * REMOTE_RANGE_CHUNK_SIZE)
  await source.readChunk(1, 4 + 80 * REMOTE_RANGE_CHUNK_SIZE)
  expect(requestedRanges()).toEqual(["bytes=10485764-10747907", "bytes=20971524-21233667"])
})
it("propagates caller cancellation to an in-flight range", async () => {
  const controller = new AbortController()
  const started = Promise.withResolvers<void>()
  mockedSafeMediaFetch.mockImplementationOnce(
    (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal
        signal?.addEventListener("abort", () => reject(signal.reason), { once: true })
        started.resolve()
      })
  )
  const pending = sourceFor(20, controller.signal).readChunk(1, 10)
  await started.promise
  controller.abort()
  await expect(pending).rejects.toBe(controller.signal.reason)
})

it("matches a byte array across prefix and random seek reads", async () => {
  const read = tuple(nat(300), nat(300)).map(
    ([size, offset]): AsyncCommand<Uint8Array, ReturnType<typeof createRemoteByteSource>> => ({
      check: () => true,
      toString: () => "read " + String(size) + " at " + String(offset),
      async run(bytes, source) {
        expect(await source.readChunk(size, offset)).toEqual(bytes.slice(offset, offset + size))
      },
    })
  )
  await assertProperty(
    asyncProperty(
      uint8Array({ minLength: 2, maxLength: 256 }),
      generateCommands([read], { maxCommands: 30 }),
      async (bytes, reads) => {
        const source = createRemoteByteSource(
          {
            url: "https://example.com/file",
            initialBuffer: bytes.slice(0, 1),
            fileSize: bytes.length,
            diagnostics: {},
          },
          { safeMediaFetch: async () => new Response(bytes.slice(1), { status: 206 }) }
        )
        await asyncModelRun(() => ({ model: bytes, real: source }), reads)
      }
    ),
    { seed: 24 }
  )
})

it("expands a disguised ZIP without refetching the prefix", async () => {
  const start = 512 * 1024
  const bytes = createZipPrefixWithFileSize(900_000, 900_000 + 30 + "Folder/inner-video.mkv".length)
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(range(bytes.slice(0, start), bytes.length))
    .mockResolvedValueOnce(range(bytes.slice(start), bytes.length, start))
  const result = await fetchMediaChunk({ initialUrl })
  expect(result.innerFilename).toBe("Folder/inner-video.mkv")
  expect(result.buffer.byteLength).toBe(900_000)
  expect(new Headers(mock.mock.calls[1][1]?.headers).get("range")).toBe("bytes=524288-" + String(bytes.length - 1))
})

it("assembles a large seek in spans of at most eight MiB", async () => {
  const size = 8 * 1024 * 1024 + 1
  const bytes = await sourceFor(size + 4).readChunk(size, 4)
  expect(bytes.byteLength).toBe(size)
  expect(mockedSafeMediaFetch.mock.calls.map(([, init]) => new Headers(init?.headers).get("range"))).toEqual([
    "bytes=4-8388611",
    "bytes=8388612-8388612",
  ])
})

it.each(["bytes 1-4/10", "bytes 0-5/10", "bytes 0-3/3"])(
  "rejects inconsistent opening range %s",
  async (contentRange) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(new Uint8Array(4), { status: 206, headers: { "content-range": contentRange } })
    )
    await expect(fetchMediaChunk({ initialUrl })).rejects.toBeInstanceOf(UpstreamFetchError)
  }
)

it("cancels a stalled opening read when the caller aborts", async () => {
  const controller = new AbortController()
  const cancel = vi.fn()
  const body = new ReadableStream(
    {
      pull() {
        controller.abort()
      },
      cancel,
    },
    { highWaterMark: 0 }
  )
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(body))
  await expect(fetchMediaChunk({ initialUrl, signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" })
  expect(cancel).toHaveBeenCalledOnce()
})
