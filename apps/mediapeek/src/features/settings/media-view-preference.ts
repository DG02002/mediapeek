import { useSyncExternalStore } from "react"

export const mediaViews = [
  { value: "default", label: "Default" },
  { value: "json", label: "JSON" },
  { value: "text", label: "Text" },
] as const
export type MediaViewMode = (typeof mediaViews)[number]["value"]

const key = "mediaView"
const fallback = (): MediaViewMode => "default"
let memory: MediaViewMode | undefined

function read(): MediaViewMode {
  if (memory) return memory
  try {
    const saved = localStorage.getItem(key)
    return mediaViews.find((option) => option.value === saved)?.value ?? fallback()
  } catch {
    return fallback()
  }
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify)
  window.addEventListener("mediapeek-view-change", notify)
  return () => {
    window.removeEventListener("storage", notify)
    window.removeEventListener("mediapeek-view-change", notify)
  }
}

export function setDefaultMediaView(value: MediaViewMode) {
  try {
    localStorage.setItem(key, value)
    memory = undefined
  } catch {
    memory = value
  }
  window.dispatchEvent(new Event("mediapeek-view-change"))
}

export function useDefaultMediaView() {
  return useSyncExternalStore(subscribe, read, fallback)
}
