import { expect, it } from "vitest"

import { transitionQueue } from "../analysis-queue"
import type { AnalysisQueueSnapshot, QueueEvent } from "../analysis-queue"

it("keeps exactly the active item analyzing across all two-item transitions", () => {
  const frontier: Array<AnalysisQueueSnapshot> = [
    { items: [], activeItemId: null },
  ]
  const visited = new Set<string>()
  for (const state of frontier) {
    const key = JSON.stringify(state)
    if (visited.has(key)) {
      continue
    }
    visited.add(key)
    const active = state.items.filter((item) => item.status === "analyzing")
    expect(active.map((item) => item.id)).toEqual(
      state.activeItemId ? [state.activeItemId] : []
    )
    expect(new Set(state.items.map((item) => item.id)).size).toBe(
      state.items.length
    )
    for (const id of ["a", "b"]) {
      const url = "https://example.org/" + id
      const events: Array<QueueEvent> = [
        { type: "add", item: { id, url, status: "queued" } },
        { type: "start", id },
        { type: "retry", id },
        { type: "cancel", id },
        { type: "failure", id, message: "failed" },
        {
          type: "progress",
          id,
          progress: { title: "Loading", message: "Reading" },
        },
        { type: "success", id, analysis: { url, outputs: { json: "{}" } } },
        { type: "remove", id },
      ]
      for (const event of events) {
        const next = transitionQueue(state, event)
        if (event.type === "remove") {
          expect(next.items.some((item) => item.id === id)).toBe(false)
        }
        if (
          ["progress", "success", "failure"].includes(event.type) &&
          id !== state.activeItemId
        ) {
          expect(next).toEqual(state)
        }
        frontier.push(next)
      }
    }
  }
  expect(visited.size).toBeGreaterThan(30)
})
