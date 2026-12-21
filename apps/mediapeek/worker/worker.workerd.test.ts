import type { AnalysisRequest } from "@mediapeek/shared/contracts/rpc"
import { expect, it, vi } from "vitest"

import worker from "./index"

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
})
