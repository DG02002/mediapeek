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

it("cancelling the RPC stream aborts an outstanding source probe", async () => {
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

it("limits parallel parsers and skips cancelled waiters", async () => {
  await fc.assert(
    fc.asyncProperty(fc.scheduler(), async (scheduler) => {
      const fileBuffer = wav()
      const reads = [Promise.withResolvers<void>(), Promise.withResolvers<void>()]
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
            if (seen.length === 2) entered.resolve()
            await reads[filename === "first.wav" ? 0 : 1].promise
            return fileBuffer.subarray(offset, offset + size)
          },
        })
      const first = analyze("first.wav"),
        second = analyze("second.wav")
      await entered.promise
      const controller = new AbortController()
      const cancelled = analyze("cancelled.wav", controller.signal)
      const last = analyze("last.wav")
      controller.abort()
      try {
        await expect(cancelled).rejects.toMatchObject({ name: "AbortError" })
        expect(seen).toHaveLength(2)
      } finally {
        const release = reads.map((read, index) =>
          scheduler.schedule(Promise.resolve(), String(index)).then(() => read.resolve())
        )
        await scheduler.waitAll()
        await Promise.all(release)
      }
      const results = await Promise.all([first, second, last])
      expect(seen[2]).toBe("last.wav")
      for (const [i, name] of ["first.wav", "second.wav", "last.wav"].entries()) {
        expect(results[i].results.json).toContain(name)
      }
    }),
    { numRuns: 6, seed: 1137 }
  )
})
