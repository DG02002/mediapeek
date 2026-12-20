import { flushSync } from "react-dom"

export function startNativeViewTransition(
  updateCallback: () => void,
  fallbackCallback?: () => void
) {
  if ("startViewTransition" in document) {
    document.startViewTransition(() => {
      flushSync(() => {
        updateCallback()
      })
    })
  } else {
    if (fallbackCallback) {
      fallbackCallback()
    } else {
      updateCallback()
    }
  }
}
