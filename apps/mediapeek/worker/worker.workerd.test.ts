import type { AnalysisRequest } from "@mediapeek/shared/contracts/rpc"
import { assert as assertProperty, asyncProperty, ipV4, string, uniqueArray } from "fast-check"
import { expect, it, vi } from "vitest"

import worker from "./index"
import { developmentLimiter } from "./rate-limit"

const endpoint = "https://example.com/resource/analyze"
const body = JSON.stringify({ url: "https://example.org/video" })
const post = (client: string, headers: Record<string, string> = {}, payload = body) =>
  new Request(endpoint, { method: "POST", headers: { "cf-connecting-ip": client, ...headers }, body: payload })
const bindings = {
  ANALYZE_RATE_LIMITER: { limit: async () => ({ success: true }) },
  ANALYZER: {
    analyzeStream: async ({ requestId }: AnalysisRequest) =>
      new Response(JSON.stringify({ type: "success", requestId, results: { json: "{}" } }) + "\n").body!,
  },
}
it("uses POST only, bounds input, and asks for verification only when enabled", async () => {
  expect((await worker.fetch(new Request(endpoint), bindings)).status).toBe(405)
  expect((await worker.fetch(post("192.0.2.1", {}, "x".repeat(8193)), bindings)).status).toBe(413)
  const challenge = await worker.fetch(post("192.0.2.1"), {
    ...bindings,
    TURNSTILE_ENABLED: "true",
    TURNSTILE_SECRET_KEY: "secret",
    TURNSTILE_SITE_KEY: "public",
  })
  expect(challenge.status).toBe(403)
  expect(await challenge.json()).toMatchObject({ turnstileSiteKey: "public", error: { code: "AUTH_REQUIRED" } })
  expect(await (await worker.fetch(post("192.0.2.1"), bindings)).json()).toMatchObject({
    success: true,
    results: { json: "{}" },
  })
})
it("propagates cancellation from the client stream to RPC exactly once", async () => {
  const cancel = vi.fn()
  const response = await worker.fetch(post("192.0.2.2", { accept: "application/x-ndjson" }), {
    ...bindings,
    ANALYZER: { analyzeStream: async () => new ReadableStream<Uint8Array>({ cancel }) },
  })
  await response.body?.cancel()
  expect(cancel).toHaveBeenCalledOnce()
})

it("keeps a rejected client from consuming another client's allowance", async () => {
  const clients = new Set<string>()
  const env = {
    ...bindings,
    ANALYZE_RATE_LIMITER: {
      limit: async ({ key }: { key: string }) => {
        const success = !clients.has(key)
        clients.add(key)
        return { success }
      },
    },
  }
  const request = async (ip: string) => {
    const response = await worker.fetch(post(ip), env)
    await response.body?.cancel()
    return response.status
  }
  expect(await request("192.0.2.3")).toBe(200)
  expect(await request("192.0.2.3")).toBe(429)
  expect(await request("192.0.2.4")).toBe(200)
  expect(await request("2001:db8:1:2::1")).toBe(200)
  expect(await request("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe(429)
  expect(await request("2001:db8:1:3::1")).toBe(200)
  expect(await request("2001:db8::1")).toBe(200)
  expect(await request("2001:db8:0:0:5::1")).toBe(429)
})

const request = () =>
  new Request("https://example.com/resource/analyze", {
    method: "POST",
    body: JSON.stringify({ url: "https://example.com/file" }),
  })
it("fails closed and keeps arbitrary upstream errors out of responses", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {})
  try {
    await assertProperty(
      asyncProperty(string(), async (detail) => {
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
        expect(await denied.json()).toMatchObject({ error: { code: "RATE_LIMITED", retryable: false } })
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

it("logs the full link that was entered", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {})
  const analyzeStream = vi.fn(bindings.ANALYZER.analyzeStream)
  const url = "https://example.org/films/video.mkv?token=example#part"
  try {
    const response = await worker.fetch(post("192.0.2.6", {}, JSON.stringify({ url })), {
      ...bindings,
      ANALYZER: { analyzeStream },
    })
    expect(response.status).toBe(200)
    expect(analyzeStream).toHaveBeenCalledWith(expect.objectContaining({ url }))
    expect(log).toHaveBeenCalledOnce()
    const [entry] = log.mock.calls[0]
    expect(JSON.parse(String(entry))).toMatchObject({ status: 200, link: url })
  } finally {
    log.mockRestore()
  }
})

it("bounds development buckets on insertion and enforces each window", async () => {
  await assertProperty(
    asyncProperty(uniqueArray(ipV4(), { minLength: 5, maxLength: 20 }), async (keys) => {
      const limiter = developmentLimiter(4)
      for (const key of keys) {
        for (let count = 1; count <= 11; count++) {
          expect((await limiter.limit({ key })).success).toBe(count <= 10)
        }
        expect(limiter.size).toBeLessThanOrEqual(4)
      }
      expect((await limiter.limit({ key: keys[0] })).success).toBe(true)
    }),
    { seed: 73, numRuns: 10 }
  )
})

it("returns the release identity only when admission control is available", async () => {
  const health = new Request("https://example.com/healthz")
  const ok = await worker.fetch(health.clone(), { ...bindings, COMMIT_HASH: "abc", SERVICE_VERSION: "v1" })
  expect(await ok.json()).toEqual({ ok: true, commit: "abc", version: "v1" })
  expect((await worker.fetch(health.clone(), { ANALYZER: bindings.ANALYZER })).status).toBe(503)
})
it.each([true, false])("tells the browser whether an analyzer failure can be retried (%s)", async (retryable) => {
  const response = await worker.fetch(post("192.0.2.6"), {
    ...bindings,
    ANALYZER: {
      analyzeStream: async ({ requestId }: AnalysisRequest) =>
        new Response(
          JSON.stringify({
            type: "error",
            requestId,
            error: { code: "INTERNAL_ERROR", message: "Failed", retryable },
          }) + "\n"
        ).body!,
    },
  })
  expect(response.status).toBe(502)
  expect(await response.json()).toMatchObject({ error: { message: "Failed", retryable } })
})
it("forwards the terminal result through the streaming endpoint", async () => {
  const response = await worker.fetch(post("192.0.2.5", { accept: "application/x-ndjson" }), bindings)
  expect(response.headers.get("content-type")).toContain("application/x-ndjson")
  const events = (await response.text()).trim().split("\n")
  expect(events).toHaveLength(1)
  expect(JSON.parse(events[0])).toMatchObject({ type: "success", results: { json: "{}" } })
})
