import type { AnalyzeProgressStage } from "@mediapeek/shared/analyze-progress"
export const checkpoint = {
  request_received: "connect",
  initial_fetch_started: "connect",
  waiting_for_first_byte: "connect",
  first_byte_received: "read",
  initial_segment_reading: "read",
  no_range_fallback_started: "connect",
  source_range_unsupported: "read",
  analysis_started: "inspect",
  remote_seek_fetch_started: "seek",
  analysis_completed: "report",
} as const satisfies Record<AnalyzeProgressStage, string>

type Checkpoint = (typeof checkpoint)[AnalyzeProgressStage]
export type Timings = Partial<Record<Checkpoint, number>>
export function validTimings(value: unknown): value is Timings {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([key, ms]) =>
        Object.values(checkpoint).some((id) => id === key) && typeof ms === "number" && Number.isFinite(ms) && ms >= 0
    )
  )
}
export function startTiming() {
  let previous = performance.now()
  let current: Checkpoint = "connect"
  const timings: Timings = {}
  return (stage?: AnalyzeProgressStage) => {
    const now = performance.now()
    timings[current] = (timings[current] ?? 0) + now - previous
    previous = now
    current = stage ? checkpoint[stage] : "connect"
    timings[current] ??= 0
    return { ...timings }
  }
}
