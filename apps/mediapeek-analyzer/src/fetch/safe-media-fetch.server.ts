import { SOURCE_TOO_SLOW, SOURCE_UNREACHABLE, SourceUnavailableError, UpstreamFetchError } from "./error-utils"
import { validateUrl } from "./server-utils"

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const MAX_REDIRECTS = 5
const BROKEN_REDIRECT = "This link redirects to an address that doesn’t work. Get a new link to the file."
const getFetchError = (cause: unknown, signal?: AbortSignal) => {
  if (signal?.aborted) {
    if (signal.reason instanceof Error && signal.reason.name === "TimeoutError") {
      return new SourceUnavailableError(SOURCE_TOO_SLOW, cause)
    }
    const reason: unknown = signal.reason
    return reason ?? cause
  }
  return new UpstreamFetchError(SOURCE_UNREACHABLE, cause)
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
      throw new SourceUnavailableError(
        "This link keeps redirecting and never reaches a file. Open it in your browser, then copy the link to the file itself."
      )
    }
    const location = response.headers.get("location")
    if (!location) {
      throw new SourceUnavailableError(BROKEN_REDIRECT)
    }
    let nextUrl: URL
    try {
      nextUrl = new URL(location, currentUrl)
    } catch {
      throw new SourceUnavailableError(BROKEN_REDIRECT)
    }
    currentUrl = nextUrl
    if (response.status === 303) {
      request.method = "GET"
      delete request.body
    }
  }
}
