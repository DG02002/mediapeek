import { useCallback } from "react"

export function useHapticFeedback() {
  const vibrate = useCallback((pattern: number | Array<number>) => {
    if ("vibrate" in navigator) {
      navigator.vibrate(pattern)
    }
  }, [])

  const triggerSuccess = useCallback(() => {
    vibrate(50)
  }, [vibrate])

  const triggerCreativeSuccess = useCallback(() => {
    vibrate([50, 75, 50])
  }, [vibrate])

  const triggerError = useCallback(() => {
    vibrate([50, 100, 50])
  }, [vibrate])

  return {
    triggerSuccess,
    triggerCreativeSuccess,
    triggerError,
  }
}
