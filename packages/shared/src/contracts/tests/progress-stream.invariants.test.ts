import { it, expect } from "vitest"

import { advanceStream } from "../stream"
import type { StreamState, StreamEvent } from "../stream"

it("settles exactly once on the first terminal event and never writes after settlement", () => {
  const events: ReadonlyArray<StreamEvent> = [
    "progress",
    "success",
    "error",
    "cancel",
    "upstreamAbort",
    "upstreamError",
  ]
  const queue: Array<{
    state: StreamState
    settlements: number
    terminals: number
  }> = [{ state: "open", settlements: 0, terminals: 0 }]
  const visited = new Set<StreamState>()
  for (const current of queue) {
    if (visited.has(current.state)) {
      continue
    }
    visited.add(current.state)
    for (const event of events) {
      const next = advanceStream(current.state, event)
      const settlements = current.settlements + Number(next.settle)
      const terminals =
        current.terminals + Number(next.emit && event !== "progress")
      const closed = current.state !== "open" || event !== "progress"
      expect(settlements).toBe(Number(closed))
      expect(terminals).toBeLessThanOrEqual(1)
      expect(next.emit).toBe(
        current.state === "open" &&
          ["progress", "success", "error"].includes(event)
      )
      expect(next.state).toBe(
        current.state === "open" && event !== "progress" ? event : current.state
      )
      queue.push({ state: next.state, settlements, terminals })
    }
  }
  expect(visited.size).toBe(6)
})
