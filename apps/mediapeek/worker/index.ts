import { analysisOutputFormats } from "@mediapeek/shared/analysis-output-formats"
import { isStreamEvent } from "@mediapeek/shared/analyze-progress"
import type { AnalyzeStreamEvent } from "@mediapeek/shared/analyze-progress"
import {
  ANALYZE_URL_MAX_LENGTH,
  ANALYZE_PROGRESS_STREAM_CONTENT_TYPE,
  MEDIAPEEK_PROBLEM_MESSAGE,
} from "@mediapeek/shared/constants"
import type { AnalyzerBinding } from "@mediapeek/shared/contracts/rpc"
import { readLines, readStreamBytesWithinLimit } from "@mediapeek/shared/contracts/stream"

import { clientKey, developmentLimiter } from "./rate-limit"
import type { RateLimiter } from "./rate-limit"
import { verify } from "./turnstile"
import type { Gate } from "./turnstile"

interface Environment extends Gate {
  ANALYZER: AnalyzerBinding
  APP_ENV?: string
  ANALYZE_RATE_LIMITER?: RateLimiter
  COMMIT_HASH?: string
  SERVICE_VERSION?: string
}
const local = developmentLimiter()
const headers = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "strict-transport-security": "max-age=31536000; includeSubDomains; preload",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
}
function parseRequest(bytes: Uint8Array) {
  const input: unknown = JSON.parse(new TextDecoder().decode(bytes))
  if (
    !input ||
    typeof input !== "object" ||
    !("url" in input) ||
    typeof input.url !== "string" ||
    input.url.length > ANALYZE_URL_MAX_LENGTH
  ) {
    return
  }
  const url = new URL(input.url)
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return
  return { url: url.href, formats: analysisOutputFormats.parse("format" in input ? input.format : undefined) }
}

export default {
  async fetch(request: Request, env: Environment): Promise<Response> {
    const limiter = env.ANALYZE_RATE_LIMITER ?? (env.APP_ENV === "development" ? local : undefined)
    const started = performance.now()
    const requestId = crypto.randomUUID()
    const path = new URL(request.url).pathname
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(90_000)])
    let settled = false
    let link: string | undefined
    function settle(status: number) {
      if (settled) return
      settled = true
      console.log(
        JSON.stringify({
          requestId,
          status,
          elapsedMs: Math.round(performance.now() - started),
          version: env.SERVICE_VERSION,
          method: request.method,
          route: path === "/healthz" ? "health" : "analysis",
          link,
        })
      )
    }
    function json(body: unknown, status = 200) {
      settle(status)
      return Response.json(body, { status, headers })
    }
    function fail(status: number, code: string, message: string, retryable = status >= 500) {
      return json(
        {
          success: false,
          requestId,
          error: { code, message, retryable },
          turnstileSiteKey: status === 403 ? env.TURNSTILE_SITE_KEY : undefined,
        },
        status
      )
    }
    try {
      if (path === "/healthz" && request.method === "GET") {
        if (!limiter) {
          return json({ ok: false, reason: "ANALYZE_RATE_LIMITER_MISSING" }, 503)
        }
        return json({ ok: true, commit: env.COMMIT_HASH, version: env.SERVICE_VERSION })
      }
      if (path !== "/resource/analyze") return fail(404, "VALIDATION_FAILED", "Unknown route.")
      if (request.method !== "POST") return fail(405, "VALIDATION_FAILED", "Use POST.")
      if (!limiter) {
        return fail(
          503,
          "INTERNAL_ERROR",
          "MediaPeek isn’t available right now. This isn’t a problem with your link. Try again later."
        )
      }
      const limit = await limiter.limit({ key: clientKey(request.headers.get("cf-connecting-ip")) })
      if (!limit.success) {
        return fail(429, "RATE_LIMITED", "You’ve sent too many requests to MediaPeek. Wait one minute, then try again.")
      }
      if (!request.body) return fail(400, "VALIDATION_FAILED", "Missing request body.")
      const reader = request.body.getReader()
      const bytes = await readStreamBytesWithinLimit({ reader, maxBytes: 8192, overflow: "reject", signal }).finally(
        () => reader.releaseLock()
      )
      if (!bytes) {
        return fail(413, "VALIDATION_FAILED", "This link is too long for MediaPeek. Use a shorter link.")
      }
      let input
      try {
        input = parseRequest(bytes)
      } catch {
        return fail(
          400,
          "VALIDATION_FAILED",
          "This link isn’t valid. Enter a full link that starts with http:// or https://."
        )
      }
      if (!input) {
        return fail(
          400,
          "VALIDATION_FAILED",
          "MediaPeek can’t use this link. Enter a public link that starts with http:// or https:// and has no username or password in it."
        )
      }
      link = input.url
      if (env.TURNSTILE_ENABLED === "true") {
        if (!env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_SITE_KEY) {
          return fail(
            503,
            "INTERNAL_ERROR",
            "MediaPeek’s security check isn’t working right now. This isn’t a problem with your link. Try again later."
          )
        }
        const token = request.headers.get("cf-turnstile-response")
        if (!token) return fail(403, "AUTH_REQUIRED", "Complete the security check to analyze this link.")
        if (!(await verify(request, env.TURNSTILE_SECRET_KEY, token))) {
          return fail(403, "AUTH_INVALID", "The security check didn’t pass. Try again.")
        }
      }
      signal.throwIfAborted()
      const pending = env.ANALYZER.analyzeStream({ ...input, requestId, timeoutMs: 25_000 })
      const interrupted = Promise.withResolvers<never>()
      const interrupt = () => interrupted.reject(signal.reason)
      signal.addEventListener("abort", interrupt, { once: true })
      const upstream = await Promise.race([pending, interrupted.promise])
        .catch((error: unknown) => {
          if (signal.aborted) {
            void pending
              .then((stream) => stream.cancel(signal.reason))
              .catch(() => {
                /* An aborted call can also reject during cleanup. */
              })
          }
          throw error
        })
        .finally(() => signal.removeEventListener("abort", interrupt))
      const source = upstream.getReader()
      const cancel = () => {
        settle(request.signal.aborted ? 499 : 504)
        void source.cancel(signal.reason).catch(() => {
          /* Transport already closed. */
        })
      }
      signal.addEventListener("abort", cancel, { once: true })
      if (signal.aborted) {
        cancel()
      }
      const cleanup = () => signal.removeEventListener("abort", cancel)
      const abortStatus = () => (request.signal.aborted ? 499 : 504)
      if (request.headers.get("accept")?.toLowerCase().includes(ANALYZE_PROGRESS_STREAM_CONTENT_TYPE)) {
        const body = new ReadableStream<Uint8Array>({
          async pull(controller) {
            try {
              const result = await source.read()
              signal.throwIfAborted()
              if (!result.done) {
                controller.enqueue(result.value)
                return
              }
              controller.close()
              cleanup()
              settle(200)
            } catch (error) {
              cleanup()
              settle(signal.aborted ? abortStatus() : 502)
              controller.error(error)
            }
          },
          async cancel(reason) {
            cleanup()
            settle(499)
            await source.cancel(reason)
          },
        })
        return new Response(body, { headers: { ...headers, "content-type": ANALYZE_PROGRESS_STREAM_CONTENT_TYPE } })
      }
      const results: Array<Exclude<AnalyzeStreamEvent, { type: "progress" }>> = []
      try {
        await readLines(source, (line) => {
          if (!line.trim()) return
          const event: unknown = JSON.parse(line)
          if (!isStreamEvent(event) || event.requestId !== requestId || results.length) {
            throw new Error("Invalid analyzer event")
          }
          if (event.type !== "progress") {
            results.push(event)
          }
        })
        signal.throwIfAborted()
      } finally {
        cleanup()
      }
      const [event] = results
      if (results.length !== 1) {
        return fail(502, "UPSTREAM_FETCH_FAILED", MEDIAPEEK_PROBLEM_MESSAGE)
      }
      if (event.type === "error") {
        const { code, message, retryable } = event.error
        return fail(
          code === "VALIDATION_FAILED"
            ? 400
            : code === "RATE_LIMITED"
              ? 429
              : code === "CPU_BUDGET_EXCEEDED"
                ? 504
                : 502,
          code,
          message,
          retryable
        )
      }
      return json({ success: true, requestId, results: event.results, warnings: event.warnings })
    } catch {
      if (request.signal.aborted) return fail(499, "CLIENT_ABORTED", "The analysis was cancelled.")
      if (signal.aborted) {
        return fail(
          504,
          "UPSTREAM_FETCH_FAILED",
          "MediaPeek ran out of time before it could finish. The file’s server may be slow. Try again later."
        )
      }
      return fail(500, "INTERNAL_ERROR", MEDIAPEEK_PROBLEM_MESSAGE)
    }
  },
}
