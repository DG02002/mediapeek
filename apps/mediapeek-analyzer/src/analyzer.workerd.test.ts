import { createExecutionContext } from "cloudflare:test"
import fc from "fast-check"
import { describe, expect, it, vi } from "vitest"

import { UpstreamFetchError } from "./fetch/error-utils"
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
    expect(() => validateUrl(`http://${host}/media.mp4`)).toThrow(/local, private, or reserved/)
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
  await fc.assert(
    fc.asyncProperty(fc.scheduler(), async (scheduler) => {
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

it("keeps finished output when a later format cannot read the source", async () => {
  const fileBuffer = wav()
  let finished = false
  const { results, diagnostics } = await analyzeMediaBuffer({
    filename: "partial.wav",
    fileBuffer,
    requestedFormats: ["json", "text"],
    remoteReadChunk: async (size, offset) => {
      if (offset === 0 && finished) throw new UpstreamFetchError("Remote read budget exceeded.")
      finished = true
      return fileBuffer.subarray(offset, offset + size)
    },
  })
  expect(results.json).toContain("partial.wav")
  expect(results).not.toHaveProperty("text")
  expect(diagnostics.formatErrors).toEqual({ text: "Remote read budget exceeded." })
})

async function streamedZip(data: Uint8Array<ArrayBuffer>, trailing = 0) {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream("deflate-raw"))
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer())
  const name = new TextEncoder().encode("movie.wav")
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
  descriptorView.setUint32(12, data.length, true)
  const central = new Uint8Array(46 + name.length)
  const centralView = new DataView(central.buffer)
  centralView.setUint32(0, 0x02_01_4b_50, true)
  centralView.setUint16(8, 8, true)
  centralView.setUint16(10, 8, true)
  centralView.setUint32(20, compressed.length, true)
  centralView.setUint32(24, data.length, true)
  centralView.setUint16(28, name.length, true)
  central.set(name, 46)
  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)
  endView.setUint32(0, 0x06_05_4b_50, true)
  endView.setUint16(8, 1, true)
  endView.setUint16(10, 1, true)
  endView.setUint32(12, central.length, true)
  endView.setUint32(16, local.length + compressed.length + descriptor.length + trailing, true)
  return new Blob([local, compressed, descriptor, new Uint8Array(trailing), central, end])
}

it.each([
  ["the whole archive", 0],
  ["only the start of a larger archive", 5 * 1024 * 1024],
])("unpacks a streamed ZIP when the source ignores ranges and sends %s", async (_, trailing) => {
  const zip = await streamedZip(wav(), trailing)
  const mock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(zip))
  try {
    const { buffer, archiveEntry } = await fetchMediaChunk({ initialUrl: "https://example.com/movie.zip" })
    expect(buffer).toEqual(wav())
    expect(archiveEntry).toMatchObject({ name: "movie.wav", sizeStatus: "verified" })
  } finally {
    mock.mockRestore()
  }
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
