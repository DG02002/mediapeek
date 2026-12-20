import fc from "fast-check"
import { expect, it, vi } from "vitest"

import worker from "./index"
import { developmentLimiter } from "./rate-limit"

const request = () =>
  new Request("https://example.com/resource/analyze", {
    method: "POST",
    body: JSON.stringify({ url: "https://example.com/file" }),
  })
it("fails closed and keeps arbitrary upstream errors out of responses", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {})
  try {
    await fc.assert(
      fc.asyncProperty(fc.string(), async (detail) => {
        const ANALYZER = {
          async analyzeStream(): Promise<ReadableStream<Uint8Array>> {
            throw new Error("secret-" + detail)
          },
        }
        const unavailable = await worker.fetch(request(), { ANALYZER })
        expect(unavailable.status).toBe(503)
        const denied = await worker.fetch(request(), {
          ANALYZER,
          ANALYZE_RATE_LIMITER: { limit: async () => ({ success: false }) },
        })
        expect(denied.status).toBe(429)
        const failed = await worker.fetch(request(), {
          ANALYZER,
          ANALYZE_RATE_LIMITER: { limit: async () => ({ success: true }) },
        })
        expect(failed.status).toBe(500)
        expect(await failed.text()).not.toContain("secret-")
        expect(failed.headers.get("strict-transport-security")).toContain("max-age=31536000")
        expect(failed.headers.get("permissions-policy")).toContain("geolocation=()")
        expect(failed.headers.get("x-content-type-options")).toBe("nosniff")
      }),
      { seed: 21, numRuns: 25 }
    )
    expect(log).toHaveBeenCalledTimes(75)
  } finally {
    log.mockRestore()
  }
})

it("bounds development buckets on insertion and enforces each window", async () => {
  await fc.assert(
    fc.asyncProperty(fc.uniqueArray(fc.ipV4(), { minLength: 5, maxLength: 20 }), async (keys) => {
      const limiter = developmentLimiter(4)
      for (const key of keys) {
        for (let count = 1; count <= 31; count++) {
          expect((await limiter.limit({ key })).success).toBe(count <= 30)
        }
        expect(limiter.size).toBeLessThanOrEqual(4)
      }
      expect((await limiter.limit({ key: keys[0] })).success).toBe(true)
    }),
    { seed: 73, numRuns: 10 }
  )
})
