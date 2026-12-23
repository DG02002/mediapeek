import { UpstreamFetchError } from "./error-utils"
import { validateUrl } from "./server-utils"

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const MAX_REDIRECTS = 5
const getFetchError = (cause: unknown, signal?: AbortSignal) => {
  if (signal?.aborted) {
    if (signal.reason instanceof Error && signal.reason.name === "TimeoutError") {
      return new UpstreamFetchError("Media source request timed out.", cause)
    }
    const reason: unknown = signal.reason
    return reason ?? cause
  }
  return new UpstreamFetchError("Unable to retrieve media source.", cause)
}

export async function safeMediaFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  let currentUrl = new URL(input)
  // Cloudflare drops the Range header when it fills its cache, so the first read of a new URL would get the whole file.
  const request: RequestInit = { ...init, redirect: "manual", cache: "no-store" }
  for (let redirects = 0; ; redirects++) {
    validateUrl(currentUrl.href)
    let response: Response
    try {
      response = await fetch(currentUrl, request)
    } catch (error) {
      throw getFetchError(error, request.signal ?? undefined)
    }
    if (!REDIRECT_STATUSES.has(response.status)) return response
    await response.body?.cancel()
    if (redirects >= MAX_REDIRECTS) {
      throw new UpstreamFetchError("Too many media redirects.")
    }
    const location = response.headers.get("location")
    if (!location) {
      throw new UpstreamFetchError("Invalid media redirect: Missing Location header.")
    }
    let nextUrl: URL
    try {
      nextUrl = new URL(location, currentUrl)
    } catch {
      throw new UpstreamFetchError("Invalid media redirect: Invalid Location header.")
    }
    currentUrl = nextUrl
    if (response.status === 303) {
      request.method = "GET"
      delete request.body
    }
  }
}
