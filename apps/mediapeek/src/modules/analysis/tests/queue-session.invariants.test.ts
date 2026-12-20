import { expect, it, vi } from "vitest"

import { transitionQueue } from "../analysis-queue"
import type { AnalysisQueueSnapshot, QueueEvent } from "../analysis-queue"
import { createBrowserAnalysisSession } from "../analysis-session"

it("keeps exactly the active item analyzing across all two-item transitions", () => {
  const frontier: Array<AnalysisQueueSnapshot> = [{ items: [], activeItemId: null }]
  const visited = new Set<string>()
  for (const state of frontier) {
    const key = JSON.stringify(state)
    if (visited.has(key)) {
      continue
    }
    visited.add(key)
    const active = state.items.filter((item) => item.status === "analyzing")
    expect(active.map((item) => item.id)).toEqual(state.activeItemId ? [state.activeItemId] : [])
    expect(new Set(state.items.map((item) => item.id)).size).toBe(state.items.length)
    for (const id of ["a", "b"]) {
      const url = "https://example.org/" + id
      const events: Array<QueueEvent> = [
        { type: "add", item: { id, url, status: "queued" } },
        { type: "start", id },
        { type: "retry", id },
        { type: "cancel", id },
        { type: "failure", id, message: "failed" },
        { type: "progress", id, progress: { title: "Loading", message: "Reading" } },
        { type: "success", id, analysis: { url, outputs: { json: "{}" } } },
        { type: "remove", id },
      ]
      for (const event of events) {
        const next = transitionQueue(state, event)
        if (event.type === "remove") {
          expect(next.items.some((item) => item.id === id)).toBe(false)
        }
        if (["progress", "success", "failure"].includes(event.type) && id !== state.activeItemId) {
          expect(next).toEqual(state)
        }
        frontier.push(next)
      }
    }
  }
  expect(visited.size).toBeGreaterThan(30)
})

it("preserves finished outputs and ignores late responses in every completion and cancellation order", async () => {
  const events = ["text", "xml", "html", "cancel"] as const
  type Event = (typeof events)[number]
  const orders: Array<Array<Event>> = [[]]
  const fetchSpy = vi.spyOn(globalThis, "fetch")
  try {
    for (const order of orders) {
      if (order.length < events.length) {
        for (const event of events) if (!order.includes(event)) orders.push([...order, event])
        continue
      }
      const session = createBrowserAnalysisSession({
        initialAnalysis: { url: "https://example.org/media", outputs: { json: "{}" } },
      })
      const pending = new Map<Exclude<Event, "cancel">, () => Promise<void>>()
      const expected: Record<string, string> = { json: "{}" }
      let cancelled = false
      for (const format of ["text", "xml", "html"] as const) {
        const response = Promise.withResolvers<Response>()
        fetchSpy.mockReturnValueOnce(response.promise)
        const output = session.output(format)
        pending.set(format, async () => {
          const content = format === "text" ? "" : format
          response.resolve(Response.json({ success: true, requestId: format, results: { [format]: content } }))
          if (cancelled) await expect(output).rejects.toMatchObject({ name: "AbortError" })
          else {
            expect(await output).toBe(content)
            expected[format] = content
          }
        })
      }
      for (const event of order) {
        if (event === "cancel") {
          session.cancel()
          cancelled = true
        } else {
          const finish = pending.get(event)
          if (!finish) throw new Error("Missing pending output")
          await finish()
        }
        const state = session.getSnapshot()
        if (state.phase !== "ready") throw new Error("Lost the initial analysis")
        expect(state.analysis.outputs).toEqual(expected)
      }
      session.dispose()
    }
  } finally {
    fetchSpy.mockRestore()
  }
})
