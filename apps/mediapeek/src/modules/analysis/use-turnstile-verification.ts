import { useCallback, useEffect, useRef, useState } from "react"

import type { TurnstileWidgetHandle } from "~/components/turnstile-widget"

export type TurnstileVerification = ReturnType<typeof useTurnstileVerification>

export const useTurnstileVerification = () => {
  const [isOpen, setIsOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const widgetRef = useRef<TurnstileWidgetHandle>(null)
  const tokenResolverRef = useRef<((token: string | null) => void) | null>(null)
  const tokenPromiseRef = useRef<Promise<string | null> | null>(null)

  const [siteKey, setSiteKey] = useState("")
  const enabled = siteKey.length > 0
  const settle = useCallback((token: string | null) => {
    const resolve = tokenResolverRef.current
    tokenResolverRef.current = null
    tokenPromiseRef.current = null
    resolve?.(token)
  }, [])

  const requestToken = useCallback(
    async (key?: string, signal?: AbortSignal) => {
      if (!key || signal?.aborted) {
        return null
      }

      if (tokenPromiseRef.current) {
        return tokenPromiseRef.current
      }

      widgetRef.current?.reset()

      if (inputRef.current) {
        inputRef.current.value = ""
      }

      setSiteKey(key)
      setIsOpen(true)

      const tokenPromise = new Promise<string | null>((resolve) => {
        tokenResolverRef.current = resolve
      })

      tokenPromiseRef.current = tokenPromise

      const cancel = () => {
        setIsOpen(false)
        settle(null)
      }
      signal?.addEventListener("abort", cancel, { once: true })
      try {
        return await tokenPromise
      } finally {
        signal?.removeEventListener("abort", cancel)
      }
    },
    [settle]
  )

  useEffect(() => () => settle(null), [settle])

  return {
    enabled,
    siteKey,
    inputRef,
    widgetRef,
    isOpen,
    setIsOpen,
    settle,
    requestToken,
  }
}
