import fc from "fast-check"
import { it, expect } from "vitest"

import { readLines, readStreamBytesWithinLimit } from "../stream"

it("matches truncation and rejection across arbitrary chunks", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.uint8Array(),
      fc.nat(32),
      fc.integer({ min: 1, max: 8 }),
      fc.constantFrom("truncate" as const, "reject" as const),
      async (bytes, maxBytes, width, overflow) => {
        let offset = 0
        const reader = new ReadableStream<Uint8Array>({
          pull(controller) {
            if (offset >= bytes.length) {
              controller.close()
            } else {
              controller.enqueue(bytes.slice(offset, (offset += width)))
            }
          },
        }).getReader()
        expect(
          await readStreamBytesWithinLimit({ reader, maxBytes, overflow })
        ).toEqual(
          overflow === "reject" && bytes.length > maxBytes
            ? null
            : bytes.slice(0, maxBytes)
        )
      }
    ),
    { seed: 123 }
  )
})
it("decodes split UTF-8 and cancels an oversized open stream", async () => {
  const lines: Array<string> = []
  let cancelled = false
  const reader = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of new TextEncoder().encode("🎧\n12345")) {
        controller.enqueue(Uint8Array.of(byte))
      }
    },
    cancel() {
      cancelled = true
    },
  }).getReader()
  await expect(
    readLines(reader, (line) => lines.push(line), 4)
  ).rejects.toThrow(RangeError)
  expect(lines).toEqual(["🎧"])
  expect(cancelled).toBe(true)
})
it("cancels a blocked read on abort", async () => {
  const controller = new AbortController()
  const reader = new ReadableStream<Uint8Array>().getReader()
  const result = readStreamBytesWithinLimit({
    reader,
    maxBytes: 8,
    overflow: "reject",
    signal: controller.signal,
  })
  controller.abort()
  await expect(result).rejects.toBe(controller.signal.reason)
})
