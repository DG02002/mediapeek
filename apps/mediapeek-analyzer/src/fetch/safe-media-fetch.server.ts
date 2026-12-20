import { UpstreamFetchError } from "./error-utils"
import { validateUrl } from "./server-utils"

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const MAX_REDIRECTS = 5

type SafeMediaFetchOptions = {
  currentUrl: URL
  init: RequestInit
  headers: Headers
  redirectCount: number
}

const getFetchError = (cause: unknown, signal?: AbortSignal) => {
  if (signal?.aborted) {
    if (
      signal.reason instanceof Error &&
      signal.reason.name === "TimeoutError"
    ) {
      return new UpstreamFetchError("Media source request timed out.", cause)
    }

    const reason: unknown = signal.reason
    return reason ?? cause
  }

  return new UpstreamFetchError("Unable to retrieve media source.", cause)
}

const followSafeMediaRedirects = async (
  options: SafeMediaFetchOptions
): Promise<Response> => {
  validateUrl(options.currentUrl.href)

  let response: Response

  try {
    response = await fetch(options.currentUrl, {
      ...options.init,
      headers: options.headers,
      redirect: "manual",
    })
  } catch (error) {
    throw getFetchError(error, options.init.signal ?? undefined)
  }

  if (!REDIRECT_STATUSES.has(response.status)) {
    return response
  }

  await response.body?.cancel()

  if (options.redirectCount >= MAX_REDIRECTS) {
    throw new UpstreamFetchError("Too many media redirects.")
  }

  const location = response.headers.get("location")

  if (!location) {
    throw new UpstreamFetchError(
      "Invalid media redirect: Missing Location header."
    )
  }

  let nextUrl: URL

  try {
    nextUrl = new URL(location, options.currentUrl)
  } catch {
    throw new UpstreamFetchError(
      "Invalid media redirect: Invalid Location header."
    )
  }

  validateUrl(nextUrl.href)

  return followSafeMediaRedirects({
    ...options,
    currentUrl: nextUrl,
    init:
      response.status === 303
        ? { ...options.init, method: "GET", body: undefined }
        : options.init,
    redirectCount: options.redirectCount + 1,
  })
}

export const safeMediaFetch = (
  input: string | URL,
  init: RequestInit = {}
): Promise<Response> =>
  followSafeMediaRedirects({
    currentUrl: new URL(input),
    init,
    headers: new Headers(init.headers),
    redirectCount: 0,
  })
