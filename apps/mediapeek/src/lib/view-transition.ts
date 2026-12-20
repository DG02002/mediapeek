import { flushSync } from "react-dom"

export function startNativeViewTransition(update: () => void) {
  if ("startViewTransition" in document && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.startViewTransition(() => flushSync(update))
  } else {
    update()
  }
}
