import type { AnalysisRequest } from "@mediapeek/shared/contracts/rpc"
import { expect, it, vi } from "vitest"

import worker from "./index"

const endpoint = "https://example.com/resource/analyze"
const body = JSON.stringify({ url: "https://example.org/video" })
const post = (headers?: HeadersInit) =>
  new Request(endpoint, { method: "POST", headers, body })
const bindings = {
  ANALYZE_RATE_LIMITER: { limit: async () => ({ success: true }) },
  ANALYZER: {
    analyzeStream: async ({ requestId }: AnalysisRequest) =>
      new Response(
        JSON.stringify({
          type: "success",
          requestId,
          results: { json: "{}" },
        }) + "\n"
      ).body!,
  },
}
it("uses POST only, bounds input, and asks for verification only when enabled", async () => {
  expect((await worker.fetch(new Request(endpoint), bindings)).status).toBe(405)
  expect(
    (
      await worker.fetch(
        new Request(endpoint, { method: "POST", body: "x".repeat(8193) }),
        bindings
      )
    ).status
  ).toBe(413)
  const challenge = await worker.fetch(post(), {
    ...bindings,
    TURNSTILE_ENABLED: "true",
    TURNSTILE_SECRET_KEY: "secret",
    TURNSTILE_SITE_KEY: "public",
  })
  expect(challenge.status).toBe(403)
  expect(await challenge.json()).toMatchObject({
    turnstileSiteKey: "public",
    error: { code: "AUTH_REQUIRED" },
  })
  expect(await (await worker.fetch(post(), bindings)).json()).toMatchObject({
    success: true,
    results: { json: "{}" },
  })
})
it("propagates cancellation from the client stream to RPC exactly once", async () => {
  const cancel = vi.fn()
  const response = await worker.fetch(
    post({ accept: "application/x-ndjson" }),
    {
      ...bindings,
      ANALYZER: {
        analyzeStream: async () => new ReadableStream<Uint8Array>({ cancel }),
      },
    }
  )
  await response.body?.cancel()
  expect(cancel).toHaveBeenCalledOnce()
})
