import "fake-indexeddb/auto"
import { renderHook, act } from "@testing-library/react"
import { StrictMode } from "react"
import { expect, it, vi } from "vitest"

import { reportStorageStore } from "~/modules/reports/report-storage"

import { AnalysisProvider } from "../analysis-provider"
import { useAnalysis } from "../use-analysis"

it("persists interrupted, failed and retried analyses under one ID across StrictMode replays", async () => {
  const failed = Promise.withResolvers<Response>()
  const started = Promise.withResolvers<void>()
  const outputs = { json: "{}", text: "", xml: "<file/>", html: "<p>test</p>" }
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockImplementationOnce(() => {
      started.resolve()
      return failed.promise
    })
    .mockResolvedValueOnce(Response.json({ success: true, requestId: "two", results: outputs }))
  try {
    const { result } = renderHook(useAnalysis, {
      wrapper: ({ children }) => (
        <StrictMode>
          <AnalysisProvider>{children}</AnalysisProvider>
        </StrictMode>
      ),
    })
    const { analysisStore } = result.current
    const url = "https://example.org/movie"
    const settle = async (action: () => void) => {
      await act(async () => {
        const finished = Promise.withResolvers<void>()
        const unsubscribe = analysisStore.subscribe(() => {
          if (!analysisStore.getSnapshot().items.length) finished.resolve()
        })
        action()
        await finished.promise
        unsubscribe()
      })
      await reportStorageStore.list()
    }
    await act(async () => {
      analysisStore.add(url)
      await started.promise
    })
    const id = analysisStore.getSnapshot().activeItemId
    if (!id) throw Error("Missing analysis")
    await reportStorageStore.list()
    expect(reportStorageStore.getSnapshot().reports).toMatchObject([
      { id, sourceUrl: url, status: "analyzing", recoveryCount: 0 },
    ])
    await settle(() =>
      failed.resolve(
        Response.json(
          {
            success: false,
            requestId: "one",
            error: { code: "VALIDATION_FAILED", message: "Invalid media", retryable: false },
          },
          { status: 400 }
        )
      )
    )
    expect(reportStorageStore.getSnapshot().reports).toMatchObject([
      { id, sourceUrl: url, failure: expect.stringContaining("Invalid media") },
    ])
    await settle(() => analysisStore.retry(id, undefined, undefined, url))
    const { reports } = reportStorageStore.getSnapshot()
    expect(reports).toMatchObject([{ id, sourceUrl: url, outputs, status: "done", recoveryCount: 0 }])
    expect(reports[0].failure).toBeUndefined()
    expect(JSON.parse(String(fetchSpy.mock.calls[0][1]?.body))).toEqual({
      url,
      format: ["json", "text", "xml", "html"],
    })
  } finally {
    fetchSpy.mockRestore()
  }
})

it("recovers only the opened report after remounting and commits the new output", async () => {
  const { useStoredReports } = await import("~/modules/reports/use-stored-reports")
  const url = "https://example.org/reload"
  const pending = {
    status: "analyzing" as const,
    sourceUrl: url,
    filename: "reload",
    analyzedAt: new Date().toISOString(),
    outputs: {},
  }
  const other = await reportStorageStore.save({ ...pending, sourceUrl: url + "2" })
  const target = await reportStorageStore.save(pending)
  const locks = {
    request: vi.fn(async (_name: string, _options: unknown, callback: (lock: object) => Promise<void>) => callback({})),
  }
  vi.stubGlobal("navigator", { locks })
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ success: true, requestId: "reloaded", results: { json: "{}", text: "" } }))
  const done = Promise.withResolvers<void>()
  const stop = reportStorageStore.subscribe(() => {
    if (reportStorageStore.getSnapshot().reports.some((row) => row.id === target.id && row.status === "done")) {
      done.resolve()
    }
  })
  try {
    const { unmount } = renderHook(() => useStoredReports({ recover: true, itemId: target.id }), {
      wrapper: ({ children }) => (
        <StrictMode>
          <AnalysisProvider>{children}</AnalysisProvider>
        </StrictMode>
      ),
    })
    await act(async () => {
      await done.promise
    })
    unmount()
    await reportStorageStore.list()
    const rows = reportStorageStore.getSnapshot().reports
    expect(rows.find((row) => row.id === target.id)).toMatchObject({
      status: "done",
      recoveryCount: 1,
      outputs: { json: "{}", text: "" },
    })
    expect(rows.find((row) => row.id === other.id)).toEqual(other)
    expect(fetchSpy).toHaveBeenCalledOnce()
    expect(locks.request).toHaveBeenCalledOnce()
  } finally {
    stop()
    fetchSpy.mockRestore()
    vi.unstubAllGlobals()
  }
})
