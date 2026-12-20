import { describe, expect, it } from "vitest"

import { validateUrl } from "./fetch/server-utils"

const blockedHosts = [
  { host: "0x7f.0.0.1", canonicalHost: "127.0.0.1" },
  { host: "0177.0.0.1", canonicalHost: "127.0.0.1" },
  { host: "2130706433", canonicalHost: "127.0.0.1" },
  { host: "0x7f000001", canonicalHost: "127.0.0.1" },
  { host: "127.1", canonicalHost: "127.0.0.1" },
]

describe("validateUrl in workerd", () => {
  it.each(blockedHosts)(
    "rejects $host after workerd canonicalizes it to $canonicalHost",
    ({ host, canonicalHost }) => {
      expect(new URL(`http://${host}/`).hostname).toBe(canonicalHost)
      expect(() => validateUrl(`http://${host}/media.mp4`)).toThrow(
        /local, private, or reserved/
      )
    }
  )

  it("accepts a public octal IPv4 address after canonicalization", () => {
    expect(new URL("http://010.010.010.010/").hostname).toBe("8.8.8.8")
    expect(() => validateUrl("http://010.010.010.010/media.mp4")).not.toThrow()
  })
})

import { analyzeMediaBuffer } from "./mediainfo/mediainfo.server"
it("parses real WAV bytes repeatedly with the precompiled module", async () => {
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
