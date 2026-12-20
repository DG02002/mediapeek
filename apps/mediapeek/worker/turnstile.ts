import { readStreamBytesWithinLimit } from "@mediapeek/shared/contracts/stream"
export interface Gate {
  TURNSTILE_ENABLED?: string
  TURNSTILE_SITE_KEY?: string
  TURNSTILE_SECRET_KEY?: string
}
export async function verify(request: Request, secret: string, token: string) {
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(5000)])
  const response = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      signal,
      redirect: "error",
    }
  )
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error("Verification unavailable")
  }
  const reader = response.body.getReader()
  try {
    const bytes = await readStreamBytesWithinLimit({
      reader,
      maxBytes: 8192,
      overflow: "reject",
      signal,
    })
    if (!bytes) {
      return false
    }
    const result: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return (
      !!result &&
      typeof result === "object" &&
      "success" in result &&
      result.success === true &&
      "hostname" in result &&
      result.hostname === new URL(request.url).hostname
    )
  } finally {
    reader.releaseLock()
  }
}
