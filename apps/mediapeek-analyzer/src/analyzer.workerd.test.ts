import { createExecutionContext } from "cloudflare:test"
import fc from "fast-check"
import { describe, expect, it, vi } from "vitest"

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
