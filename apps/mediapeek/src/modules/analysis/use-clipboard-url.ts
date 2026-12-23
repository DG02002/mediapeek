import { useCallback, useEffect, useState, useSyncExternalStore } from "react"

export type ClipboardPermission = "prompt" | "granted" | "denied" | "every-time" | "unsupported"
type ClipboardReadResult = { allowed: boolean; text: string | null }
const subscribeToClipboardAvailability = () => () => undefined
const getClipboardAvailability = () =>
  typeof navigator !== "undefined" && "clipboard" in navigator && typeof navigator.clipboard.readText === "function"
const getServerClipboardAvailability = () => false
function getClipboardUrl(text: string, ignoredUrl: string | null) {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length >= 2000 || trimmed === ignoredUrl) {
    return null
  }
  try {
    const url = new URL(trimmed)
    return url.protocol === "http:" || url.protocol === "https:" ? trimmed : null
  } catch {
    return null
  }
}

export function useClipboardUrl() {
  const [clipboardUrl, setClipboardUrl] = useState<string | null>(() => {
    if (import.meta.env.DEV && import.meta.env.VITE_DEV_SEED === "1" && typeof window !== "undefined") {
      const demo = new URLSearchParams(window.location.search).get("demo")
      if (demo === "clipboard") return "https://media.example/Feature.Master.UHD.mkv"
    }
    return null
  })
  const [ignoredUrl, setIgnoredUrl] = useState<string | null>(null)
  const [permission, setPermission] = useState<Exclude<ClipboardPermission, "unsupported">>("prompt")
  const isClipboardApiSupported = useSyncExternalStore(
    subscribeToClipboardAvailability,
    getClipboardAvailability,
    getServerClipboardAvailability
  )
  useEffect(() => {
    if (
      !isClipboardApiSupported ||
      !("permissions" in navigator) ||
      typeof navigator.permissions.query !== "function"
    ) {
      return
    }
    let active = true
    let status: PermissionStatus | undefined
    const sync = () => {
      if (status && active) {
        setPermission(status.state)
      }
    }
    const permissions: { query(options: { name: string }): Promise<PermissionStatus> } = navigator.permissions
    void permissions
      .query({ name: "clipboard-read" })
      .then((result) => {
        if (!active) return
        status = result
        sync()
        status.addEventListener("change", sync)
      })
      .catch(() => {
        // Safari and Firefox never remember clipboard access. They only allow a read during a click.
        if (active) setPermission("every-time")
      })
    return () => {
      active = false
      status?.removeEventListener("change", sync)
    }
  }, [isClipboardApiSupported])
  const readClipboard = useCallback(async (): Promise<ClipboardReadResult> => {
    if (!getClipboardAvailability()) {
      setClipboardUrl(null)
      return { allowed: false, text: null }
    }
    try {
      const text = await navigator.clipboard.readText()
      setPermission("granted")
      setClipboardUrl(getClipboardUrl(text, ignoredUrl))
      return { allowed: true, text }
    } catch (error) {
      if (error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError")) {
        setPermission("denied")
        setClipboardUrl(null)
      }
      return { allowed: false, text: null }
    }
  }, [ignoredUrl])
  const checkClipboard = useCallback(async () => {
    if (permission !== "granted" || !document.hasFocus()) return
    await readClipboard()
  }, [permission, readClipboard])
  const requestClipboardAccess = useCallback(async () => {
    const result = await readClipboard()
    return result.allowed
  }, [readClipboard])
  const pasteFromClipboard = useCallback(async () => {
    try {
      return await navigator.clipboard.readText()
    } catch {
      return null
    }
  }, [])
  const ignoreClipboard = useCallback(() => {
    if (clipboardUrl) {
      setIgnoredUrl(clipboardUrl)
      setClipboardUrl(null)
    }
  }, [clipboardUrl])
  useEffect(() => {
    if (permission !== "granted") return undefined
    const onFocus = () => void checkClipboard()
    const onPaste = () => void checkClipboard()
    window.addEventListener("focus", onFocus)
    document.addEventListener("paste", onPaste)
    return () => {
      window.removeEventListener("focus", onFocus)
      document.removeEventListener("paste", onPaste)
    }
  }, [checkClipboard, permission])
  const clipboardPermission: ClipboardPermission = isClipboardApiSupported ? permission : "unsupported"
  return {
    clipboardUrl,
    clipboardPermission,
    checkClipboard,
    ignoreClipboard,
    isClipboardApiSupported,
    pasteFromClipboard,
    requestClipboardAccess,
  }
}
