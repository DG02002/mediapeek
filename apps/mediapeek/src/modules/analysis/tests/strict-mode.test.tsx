import { renderHook, act } from "@testing-library/react"
import { StrictMode } from "react"
import { expect, it, vi } from "vitest"

import { AnalysisQueueProvider, useAnalysisQueue } from "../use-analysis-queue"

it("continues publishing after React replays the queue effects", async () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({
      success: true,
      requestId: "one",
      results: { json: "{}" },
    })
  )
  try {
    const { result } = renderHook(useAnalysisQueue, {
      wrapper: ({ children }) => (
        <StrictMode>
          <AnalysisQueueProvider>{children}</AnalysisQueueProvider>
        </StrictMode>
      ),
    })
    const { queue } = result.current
    await act(async () => {
      const finished = Promise.withResolvers<void>()
      const unsubscribe = queue.subscribe(() => {
        if (
          queue.getSnapshot().items[0]?.status === "done" ||
          queue.getSnapshot().items[0]?.status === "error"
        ) {
          finished.resolve()
        }
      })
      queue.add("https://example.org/movie")
      await finished.promise
      unsubscribe()
    })
    expect(result.current.snapshot.items[0]?.status).toBe("done")
  } finally {
    fetchSpy.mockRestore()
  }
})
