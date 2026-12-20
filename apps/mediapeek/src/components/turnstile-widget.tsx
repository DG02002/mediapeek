import { forwardRef, useEffect, useEffectEvent, useImperativeHandle, useRef, useState } from "react"

import { TURNSTILE_SCRIPT_LOAD_TIMEOUT_MS } from "~/constants"

interface TurnstileWidgetProps {
  siteKey: string
  onVerify: (token: string) => void
  onError: () => void
  onExpire?: () => void
}

export interface TurnstileWidgetHandle {
  reset: () => void
}

export const TurnstileWidget = forwardRef<TurnstileWidgetHandle, TurnstileWidgetProps>(
  ({ siteKey, onVerify, onError, onExpire }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null)
    const widgetIdRef = useRef<string | null>(null)

    const [isVerified, setIsVerified] = useState(false)

    const verify = useEffectEvent(onVerify)
    const fail = useEffectEvent(onError)
    const expire = useEffectEvent(() => onExpire?.())
    useImperativeHandle(ref, () => ({
      reset() {
        if (widgetIdRef.current) {
          window.turnstile?.reset(widgetIdRef.current)
        }
        setIsVerified(false)
      },
    }))
    useEffect(() => {
      const container = containerRef.current
      if (!container) {
        return
      }
      let active = true
      const existing = document.querySelector<HTMLScriptElement>("#turnstile-script")
      const script = existing ?? document.createElement("script")
      const timeout = window.setTimeout(error, TURNSTILE_SCRIPT_LOAD_TIMEOUT_MS)
      function error() {
        if (!active) {
          return
        }
        active = false
        window.clearTimeout(timeout)
        if (!window.turnstile) {
          script.remove()
        }
        fail()
      }
      function render() {
        if (!active) {
          return
        }
        window.clearTimeout(timeout)
        if (!window.turnstile || !container) {
          error()
          return
        }
        try {
          widgetIdRef.current = window.turnstile.render(container, {
            sitekey: siteKey,
            theme: "auto",
            callback: (token) => {
              if (active) {
                setIsVerified(true)
                verify(token)
              }
            },
            "expired-callback": () => {
              if (active) {
                setIsVerified(false)
                expire()
              }
            },
            "error-callback": error,
          })
        } catch {
          error()
        }
      }
      if (window.turnstile) {
        render()
      } else {
        script.addEventListener("load", render)
        script.addEventListener("error", error)
        if (!existing) {
          script.id = "turnstile-script"
          script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          document.head.append(script)
        }
      }
      return () => {
        active = false
        window.clearTimeout(timeout)
        script.removeEventListener("load", render)
        script.removeEventListener("error", error)
        if (widgetIdRef.current) {
          window.turnstile?.remove(widgetIdRef.current)
        }
        widgetIdRef.current = null
      }
    }, [siteKey])
    return <div hidden={isVerified} ref={containerRef} className="min-h-16.25 min-w-75" />
  }
)
TurnstileWidget.displayName = "TurnstileWidget"
