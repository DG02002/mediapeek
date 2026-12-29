import { createExecutionContext } from "cloudflare:test"
import { assert as assertProperty, asyncProperty, scheduler as createScheduler } from "fast-check"
import { describe, expect, it, vi } from "vitest"

import { ReadBudgetExceededError, ValidationFailureError } from "./fetch/error-utils"
import { fetchMediaChunk } from "./fetch/media-fetch.server"
import { validateUrl } from "./fetch/server-utils"
import AnalyzerService from "./index"
import { analyzeMediaBuffer } from "./mediainfo/mediainfo.server"

const blockedHosts = [
  { host: "0x7f.0.0.1", canonicalHost: "127.0.0.1" },
  { host: "0177.0.0.1", canonicalHost: "127.0.0.1" },
  { host: "2130706433", canonicalHost: "127.0.0.1" },
  { host: "0x7f000001", canonicalHost: "127.0.0.1" },
  { host: "127.1", canonicalHost: "127.0.0.1" },
]

describe("validateUrl in workerd", () => {
  it.each(blockedHosts)("rejects $host after workerd canonicalizes it to $canonicalHost", ({ host, canonicalHost }) => {
    expect(new URL(`http://${host}/`).hostname).toBe(canonicalHost)
    expect(() => validateUrl(`http://${host}/media.mp4`)).toThrow(/private or local/)
  })

  it("accepts a public octal IPv4 address after canonicalization", () => {
    expect(new URL("http://010.010.010.010/").hostname).toBe("8.8.8.8")
    expect(() => validateUrl("http://010.010.010.010/media.mp4")).not.toThrow()
  })
})

const wav = () => {
  const fileBuffer = new Uint8Array(2044)
  const view = new DataView(fileBuffer.buffer)
  const encoder = new TextEncoder()
  fileBuffer.set(encoder.encode("RIFF"))
  fileBuffer.set(encoder.encode("WAVEfmt "), 8)
  fileBuffer.set(encoder.encode("data"), 36)
  for (const [offset, value] of [
    [4, 2036],
    [16, 16],
    [24, 8000],
    [28, 16_000],
    [40, 2000],
  ]) {
    view.setUint32(offset, value, true)
  }
  for (const [offset, value] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ]) {
    view.setUint16(offset, value, true)
  }
  return fileBuffer
}
it("parses real WAV bytes repeatedly with the precompiled module", async () => {
  const fileBuffer = wav()
  const abort = new AbortController()
  await expect(
    analyzeMediaBuffer({
      fileBuffer,
      filename: "interrupted.wav",
      requestedFormats: ["json"],
      signal: abort.signal,
      remoteReadChunk: async () => {
        abort.abort()
        throw abort.signal.reason
      },
    })
  ).rejects.toMatchObject({ name: "AbortError" })
  for (const filename of ["first.wav", "second.wav"]) {
    const result = await analyzeMediaBuffer({
      filename,
      fileBuffer,
      fileSize: fileBuffer.length,
      requestedFormats: ["json"],
    })
    expect(result.results.json).toContain("Wave")
    expect(result.results.json).toContain(filename)
  }
})

it("keeps both MediaInfo detail levels for JSON and text in one report", async () => {
  const fileBuffer = wav()
  const { results } = await analyzeMediaBuffer({
    filename: "modes.wav",
    fileBuffer,
    fileSize: fileBuffer.length,
    requestedFormats: ["json", "text", "normalText", "normalJson"],
  })
  expect(results.json).toContain("StreamKind")
  expect(results.normalJson).toContain("modes.wav")
  expect(results.normalJson).toContain("Wave")
  expect(results.normalJson).not.toContain("StreamKind")
  expect(results.text).toContain("Kind of stream")
  expect(results.normalText).toContain("modes.wav")
  expect(results.normalText).toContain("Wave")
  expect(results.normalText).not.toContain("Kind of stream")
})

it("recovers from a parser read failure without carrying partial data into the next report", async () => {
  const fileBuffer = wav()
  const failed = await analyzeMediaBuffer({
    filename: "failed.wav",
    fileBuffer,
    requestedFormats: ["json"],
    remoteReadChunk: async () => {
      throw new WebAssembly.RuntimeError("parse failed")
    },
  })
  expect(failed.diagnostics.formatErrors.json).toContain("parse failed")
  const clean = await analyzeMediaBuffer({ filename: "clean.wav", fileBuffer, requestedFormats: ["json"] })
  expect(clean.results.json).toContain("clean.wav")
  expect(clean.results.json).not.toContain("failed.wav")
})

it("cancelling the RPC stream aborts the initial GET", async () => {
  const started = Promise.withResolvers<void>(),
    aborted = Promise.withResolvers<void>()
  const mock = vi.spyOn(globalThis, "fetch").mockImplementationOnce(
    (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal
        signal?.addEventListener(
          "abort",
          () => {
            aborted.resolve()
            reject(signal.reason)
          },
          { once: true }
        )
        started.resolve()
      })
  )
  try {
    const service = new AnalyzerService(createExecutionContext(), {})
    const reader = service
      .analyzeStream({ requestId: "one", timeoutMs: 25_000, url: "https://example.com/media", formats: ["json"] })
      .getReader()
    expect((await reader.read()).done).toBe(false)
    await started.promise
    await reader.cancel()
    await aborted.promise
    expect((await reader.read()).done).toBe(true)
  } finally {
    mock.mockRestore()
  }
})

it("serializes parses in FIFO order and skips cancelled waiters", async () => {
  await assertProperty(
    asyncProperty(createScheduler(), async (scheduler) => {
      const fileBuffer = wav()
      const read = Promise.withResolvers<void>()
      const entered = Promise.withResolvers<void>()
      const seen: Array<string> = []
      const analyze = (filename: string, signal?: AbortSignal) =>
        analyzeMediaBuffer({
          filename,
          fileBuffer,
          signal,
          requestedFormats: ["json"],
          remoteReadChunk: async (size, offset) => {
            if (!seen.includes(filename)) seen.push(filename)
            if (filename === "first.wav") entered.resolve()
            await read.promise
            return fileBuffer.subarray(offset, offset + size)
          },
        })
      const first = analyze("first.wav")
      await entered.promise
      const controller = new AbortController()
      const second = analyze("second.wav")
      const cancelled = analyze("cancelled.wav", controller.signal)
      const last = analyze("last.wav")
      const rejected = expect(cancelled).rejects.toMatchObject({ name: "AbortError" })
      const abort = scheduler.schedule(Promise.resolve(), "cancel").then(() => controller.abort())
      const release = scheduler.schedule(Promise.resolve(), "release").then(() => {
        expect(seen).toEqual(["first.wav"])
        read.resolve()
      })
      await scheduler.waitAll()
      await Promise.all([abort, release, rejected])
      const results = await Promise.all([first, second, last])
      expect(seen).toEqual(["first.wav", "second.wav", "last.wav"])
      for (const [i, name] of ["first.wav", "second.wav", "last.wav"].entries()) {
        expect(results[i].results.json).toContain(name)
      }
    }),
    { numRuns: 6, seed: 1137 }
  )
})

it("switches one parser between normal and full details in any order", async () => {
  const fileBuffer = wav()
  for (const requestedFormats of [
    ["normalJson"],
    ["json"],
    ["normalText"],
    ["text"],
    ["normalJson", "json"],
  ] as const) {
    const { results } = await analyzeMediaBuffer({ filename: "order.wav", fileBuffer, requestedFormats })
    for (const format of requestedFormats) {
      const marker = format === "json" || format === "normalJson" ? "StreamKind" : "Kind of stream"
      expect(results[format]).toContain("Wave")
      if (format === "json" || format === "text") expect(results[format]).toContain(marker)
      else expect(results[format]).not.toContain(marker)
    }
  }
})

it("aborts a stalled remote read at the analysis deadline and frees the parser", async () => {
  const fileBuffer = wav()
  let reason: unknown
  await expect(
    analyzeMediaBuffer({
      filename: "stalled.wav",
      fileBuffer,
      requestedFormats: ["json"],
      timeoutMs: 20,
      remoteReadChunk: (_size, _offset, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener(
            "abort",
            () => {
              reason = signal.reason
              reject(signal.reason)
            },
            { once: true }
          )
        }),
    })
  ).rejects.toMatchObject({ name: "CpuBudgetExceededError" })
  expect(reason).toMatchObject({ name: "TimeoutError" })
  const next = await analyzeMediaBuffer({ filename: "next.wav", fileBuffer, requestedFormats: ["json"] })
  expect(next.results.json).toContain("next.wav")
})

it("reports what it found when the read budget ends a forward walk", async () => {
  const fileBuffer = wav()
  const analyze = (opening: number) =>
    analyzeMediaBuffer({
      filename: "walk.wav",
      fileBuffer,
      requestedFormats: ["json", "text"],
      remoteReadChunk: async (_size, offset) => {
        if (offset > 0) throw new ReadBudgetExceededError("Remote read budget exceeded.")
        return fileBuffer.subarray(0, opening)
      },
    })
  const { results, diagnostics } = await analyze(200)
  expect(results.json).toContain('"@type":"Audio"')
  expect(results.text).toContain("Audio")
  expect(diagnostics.formatErrors).toEqual({})
  await expect(analyze(10)).rejects.toBeInstanceOf(ReadBudgetExceededError)
})

it("ends a slow forward walk in the middle of a read", async () => {
  const fileBuffer = wav()
  const timeout = vi
    .spyOn(AbortSignal, "timeout")
    .mockReturnValueOnce(new AbortController().signal)
    .mockReturnValueOnce(AbortSignal.abort(new DOMException("Timeout", "TimeoutError")))
  const { results } = await analyzeMediaBuffer({
    filename: "slow.wav",
    fileBuffer,
    requestedFormats: ["json"],
    remoteReadChunk: async (_size, offset, signal) => {
      signal?.throwIfAborted()
      return fileBuffer.subarray(offset, offset + 200)
    },
  }).finally(() => timeout.mockRestore())
  expect(results.json).toContain('"@type":"Audio"')
})

it("keeps finished output when a later format cannot read the source", async () => {
  const fileBuffer = wav()
  let finished = false
  const { results, diagnostics } = await analyzeMediaBuffer({
    filename: "partial.wav",
    fileBuffer,
    requestedFormats: ["json", "text"],
    remoteReadChunk: async (size, offset) => {
      if (offset === 0 && finished) throw new ValidationFailureError("Remote read budget exceeded.")
      finished = true
      return fileBuffer.subarray(offset, offset + size)
    },
  })
  expect(results.json).toContain("partial.wav")
  expect(results).not.toHaveProperty("text")
  expect(diagnostics.formatErrors).toEqual({ text: "Remote read budget exceeded." })
})

async function streamedZip(
  data: Uint8Array,
  {
    trailing = 0,
    folder = false,
    next = false,
    signed = true,
  }: { trailing?: number; folder?: boolean; next?: boolean; signed?: boolean }
) {
  const files: Array<[string, Uint8Array<ArrayBuffer>]> = [["movie.wav", data.slice()]]
  if (folder) files.unshift(["Movies/", new Uint8Array()])
  if (next) files.push(["notes.txt", new TextEncoder().encode("Notes").slice()])
  const parts: Array<Uint8Array<ArrayBuffer>> = []
  const directory: Array<Uint8Array<ArrayBuffer>> = []
  for (const [filename, content] of files) {
    const stream = new Blob([content]).stream().pipeThrough(new CompressionStream("deflate-raw"))
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer())
    const name = new TextEncoder().encode(filename)
    const local = new Uint8Array(30 + name.length)
    const localView = new DataView(local.buffer)
    localView.setUint32(0, 0x04_03_4b_50, true)
    localView.setUint16(6, 8, true)
    localView.setUint16(8, 8, true)
    localView.setUint16(26, name.length, true)
    local.set(name, 30)
    const descriptor = new Uint8Array(16)
    const descriptorView = new DataView(descriptor.buffer)
    descriptorView.setUint32(0, 0x08_07_4b_50, true)
    descriptorView.setUint32(8, compressed.length, true)
    descriptorView.setUint32(12, content.length, true)
    parts.push(local, compressed, signed ? descriptor : descriptor.subarray(4))
    const central = new Uint8Array(46 + name.length)
    const centralView = new DataView(central.buffer)
    centralView.setUint32(0, 0x02_01_4b_50, true)
    centralView.setUint16(8, 8, true)
    centralView.setUint16(10, 8, true)
    centralView.setUint32(20, compressed.length, true)
    centralView.setUint32(24, content.length, true)
    centralView.setUint16(28, name.length, true)
    central.set(name, 46)
    directory.push(central)
  }
  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)
  endView.setUint32(0, 0x06_05_4b_50, true)
  endView.setUint16(8, files.length, true)
  endView.setUint16(10, files.length, true)
  endView.setUint32(12, new Blob(directory).size, true)
  endView.setUint32(16, new Blob(parts).size + trailing, true)
  return new Blob([...parts, new Uint8Array(trailing), ...directory, end])
}

const large = 5 * 1024 * 1024
it.each([
  ["the whole archive", {}],
  ["only the start of a larger archive", { trailing: large }],
  ["an archive that starts with a folder", { folder: true }],
  ["the start of a larger archive with a folder first", { folder: true, trailing: large }],
  ["an archive without descriptor signatures", { folder: true, signed: false }],
  ["the start of a larger archive without descriptor signatures", { next: true, signed: false, trailing: large }],
])("unpacks a streamed ZIP when the source ignores ranges and sends %s", async (_, options) => {
  const zip = await streamedZip(wav(), options)
  const mock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(zip))
  try {
    const { buffer, archiveEntry } = await fetchMediaChunk({ initialUrl: "https://example.com/movie.zip" })
    expect(buffer).toEqual(wav())
    expect(archiveEntry).toMatchObject({ name: "movie.wav", sizeStatus: "verified" })
  } finally {
    mock.mockRestore()
  }
})

it("falls back to the archive itself when a streamed entry has no readable end", async () => {
  const zip = await streamedZip(wav(), { signed: false, trailing: large })
  const mock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(zip))
  try {
    const { buffer } = await fetchMediaChunk({ initialUrl: "https://example.com/movie.zip" })
    expect(buffer.subarray(0, 4)).toEqual(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))
  } finally {
    mock.mockRestore()
  }
})

it("has the fetch handler that Cloudflare requires on upload and serves nothing through it", () => {
  const { status, body } = new AnalyzerService(createExecutionContext(), {}).fetch()
  expect({ status, body }).toEqual({ status: 404, body: null })
})

it("explains the Google Drive limit without asking the browser to retry", async () => {
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("<html></html>", { headers: { "content-type": "text/html" } }))
  try {
    const service = new AnalyzerService(createExecutionContext(), {})
    const body = await new Response(
      service.analyzeStream({
        requestId: "drive",
        timeoutMs: 25_000,
        url: "https://drive.google.com/file/d/abc/view",
        formats: ["json"],
      })
    ).text()
    expect(body).toContain("Try again in 24 hours")
    expect(body).toContain('"retryable":false')
  } finally {
    mock.mockRestore()
  }
})

it.each([
  ["a missing file", async () => new Response(null, { status: 404 }), "There is no file at this link", false],
  ["a private file", async () => new Response(null, { status: 401 }), "This file is private", false],
  ["a refused request", async () => new Response(null, { status: 403 }), "refused to share this file", false],
  ["a busy server", async () => new Response(null, { status: 429 }), "server is getting too many requests", false],
  ["a broken server", async () => new Response(null, { status: 503 }), "The file’s server has a problem", true],
  ["a dead website", async () => new Response(null, { status: 530 }), "couldn’t connect to the website", false],
  ["a bad certificate", async () => new Response(null, { status: 526 }), "security certificate", false],
  ["a file that isn’t media", async () => new Response('{"error":"expired"}'), "This link works, but", false],
  [
    "a dropped connection",
    async () => new Response(new ReadableStream({ pull: (stream) => stream.error(new TypeError("Network lost")) })),
    "stopped sending the file",
    true,
  ],
])("explains %s in words a visitor understands", async (_, answer, message, retryable) => {
  const mock = vi.spyOn(globalThis, "fetch").mockImplementation(answer)
  try {
    const service = new AnalyzerService(createExecutionContext(), {})
    const url = "https://example.com/video.mp4"
    const stream = service.analyzeStream({ requestId: "error", timeoutMs: 25_000, url, formats: ["json"] })
    const lines = (await new Response(stream).text()).trim().split("\n")
    expect(JSON.parse(lines.at(-1) ?? "")).toMatchObject({
      type: "error",
      error: { message: expect.stringContaining(message), retryable },
    })
  } finally {
    mock.mockRestore()
  }
})
