import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"
import { useSyncExternalStore } from "react"

export const mediaViews = [
  { value: "default", label: "Default" },
  { value: "json", label: "JSON" },
  { value: "text", label: "Text" },
] as const
export type MediaViewMode = (typeof mediaViews)[number]["value"]

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify)
  window.addEventListener("mediapeek-view-change", notify)
  return () => {
    window.removeEventListener("storage", notify)
    window.removeEventListener("mediapeek-view-change", notify)
  }
}

function preference<T extends string>(key: string, values: ReadonlyArray<T>, initial: T) {
  let memory: T | undefined
  const fallback = () => initial
  function read() {
    if (memory !== undefined) return memory
    try {
      const saved = localStorage.getItem(key)
      return values.find((value) => value === saved) ?? initial
    } catch {
      return initial
    }
  }
  function set(value: T) {
    try {
      localStorage.setItem(key, value)
      memory = undefined
    } catch {
      memory = value
    }
    window.dispatchEvent(new Event("mediapeek-view-change"))
  }
  function useValue() {
    return useSyncExternalStore(subscribe, read, fallback)
  }
  return { set, useValue }
}

export const { set: setDefaultMediaView, useValue: useDefaultMediaView } = preference(
  "mediaView",
  mediaViews.map((option) => option.value),
  "default"
)
export const { set: setOutputDetail, useValue: useOutputDetail } = preference(
  "textDetail",
  ["normal", "full"] as const,
  "full"
)

export function selectOutput(format: "json" | "text", detail: "normal" | "full") {
  if (detail === "full") return format
  return format === "json" ? "normalJson" : "normalText"
}

const outputNames = {
  json: "JSON with full details",
  normalJson: "JSON without full details",
  text: "text with full details",
  normalText: "text without full details",
} satisfies Record<AnalysisOutputId, string>
export function describeOutput(id: AnalysisOutputId) {
  return outputNames[id]
}
