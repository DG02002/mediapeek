import "fake-indexeddb/auto"
import { afterEach, expect, it, vi } from "vitest"

import { reportStorageStore as store, clearStoredReports } from "~/modules/reports/report-storage"

import { createBrowserAnalysisSession } from "../analysis-session"
import { createAnalysisStore } from "../analysis-store"
import { runReportJob } from "../report-job"
import type { ReportJob } from "../report-job"

const url = "https://example.org/video"
const id = "test-job"
const result = { url, outputs: { json: "{}", text: "" } }
const pending = (updatedAt = Date.now(), recoveryCount = 0) =>
  store.save({
    id,
    sourceUrl: url,
    filename: "video",
    status: "analyzing",
    updatedAt,
    recoveryCount,
    analyzedAt: new Date().toISOString(),
    outputs: {},
  })
function job(analyze: ReportJob["analyze"], mode: ReportJob["mode"] = "recover"): ReportJob {
  return { id, url, mode, analyze, signal: new AbortController().signal }
}
function enableLocks() {
  const held = new Set<string>()
  vi.stubGlobal("navigator", {
    locks: {
      async request(name: string, options: { ifAvailable: boolean }, run: (lock: object | null) => Promise<void>) {
        expect(name).toBe("mediapeek:job:" + id)
        expect(options.ifAvailable).toBe(true)
        if (held.has(name)) return run(null)
        held.add(name)
        try {
          await run({})
        } finally {
          held.delete(name)
        }
      },
    },
  })
}
afterEach(async () => {
  vi.unstubAllGlobals()
  await clearStoredReports()
})

it("commits the recovery budget before fetching and holds the lock through completion", async () => {
  enableLocks()
  await pending()
  const started = Promise.withResolvers<void>()
  const response = Promise.withResolvers<typeof result>()
  const analyze = vi.fn(() => {
    started.resolve()
    return response.promise
  })
  const first = runReportJob(job(analyze))
  await started.promise
  await store.list()
  expect(store.getSnapshot().reports).toMatchObject([{ id, status: "analyzing", recoveryCount: 1 }])
  await runReportJob(job(analyze))
  response.resolve(result)
  await first
  await runReportJob(job(analyze))
  await store.list()
  expect(analyze).toHaveBeenCalledTimes(1)
  expect(store.getSnapshot().reports).toMatchObject([{ id, status: "done", outputs: result.outputs, recoveryCount: 1 }])
})

it.each([
  [300_001, 0],
  [0, 1],
])("interrupts expired or spent attempts (%i ms old, %i recoveries)", async (age, count) => {
  enableLocks()
  await pending(Date.now() - age, count)
  const analyze = vi.fn(async () => result)
  await runReportJob(job(analyze))
  expect(analyze).not.toHaveBeenCalled()
  expect(store.getSnapshot().reports).toMatchObject([{ status: "interrupted" }])
  await runReportJob(job(analyze, "retry"))
  expect(analyze).toHaveBeenCalledOnce()
  expect(store.getSnapshot().reports).toMatchObject([{ id, status: "done", recoveryCount: 0 }])
})

it("requires manual retry without locks and never resumes a failed request", async () => {
  vi.stubGlobal("navigator", {})
  await pending()
  const analyze = vi.fn(async () => {
    throw Error("429 Too many requests")
  })
  await runReportJob(job(analyze))
  expect(store.getSnapshot().reports).toMatchObject([{ status: "interrupted" }])
  expect(analyze).not.toHaveBeenCalled()
  await runReportJob(job(analyze, "retry"))
  enableLocks()
  await runReportJob(job(analyze))
  expect(analyze).toHaveBeenCalledOnce()
  expect(store.getSnapshot().reports).toMatchObject([{ status: "error", failure: "429 Too many requests" }])
})

it("does not revive a deleted analysis after a late response", async () => {
  enableLocks()
  await runReportJob(
    job(async () => {
      await store.delete(id)
      return result
    }, "new")
  )
  await store.list()
  expect(store.getSnapshot().reports).toEqual([])
})

it("persists lazy formats without dropping an empty text result or another output", async () => {
  const { createStoredSession } = await import("~/modules/reports/stored-session")
  const report = await store.save({
    id,
    sourceUrl: url,
    filename: "video",
    analyzedAt: new Date().toISOString(),
    outputs: {},
  })
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ success: true, requestId: "text", results: { text: "" } }))
    .mockResolvedValueOnce(Response.json({ success: true, requestId: "json", results: { json: "{}" } }))
  try {
    const session = createStoredSession(report)
    await Promise.all([session.output("text"), session.output("json")])
    await store.list()
    const [saved] = store.getSnapshot().reports
    expect(saved.outputs).toEqual({ json: "{}", text: "" })
    expect(await createStoredSession(saved).output("text")).toBe("")
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  } finally {
    fetchSpy.mockRestore()
  }
})

it("keeps the refreshed report when another format finishes loading during the refresh", async () => {
  enableLocks()
  const { createStoredSession } = await import("~/modules/reports/stored-session")
  await runReportJob(job(async () => ({ url, outputs: { json: "{}" } }), "new"))
  const [before] = store.getSnapshot().reports
  const json = JSON.stringify({ media: { track: [{ "@type": "General", Format: "Matroska" }] } })
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ success: true, requestId: "text", results: { text: "old" } }))
  try {
    await runReportJob(
      job(async () => {
        expect(await createStoredSession(before).output("text")).toBe("old")
        return { url, outputs: { json } }
      }, "refresh")
    )
    await store.list()
    expect(store.getSnapshot().reports.map(({ outputs }) => outputs)).toEqual([{ json }])
  } finally {
    fetchSpy.mockRestore()
  }
})

it("exchanges progress and mutation notices without broadcasting report contents", async () => {
  const { listenForReports } = await import("~/modules/reports/report-storage")
  const peer = new BroadcastChannel("mediapeek-reports")
  const received = Promise.withResolvers<unknown>()
  const close = listenForReports((event) => received.resolve(event))
  try {
    const progress = { type: "progress", id, progress: { title: "Loading", message: "Reading tracks" } }
    peer.postMessage(progress)
    expect(await received.promise).toEqual(progress)
    const updated = Promise.withResolvers<unknown>()
    peer.onmessage = (event) => updated.resolve(event.data)
    await pending()
    expect(await updated.promise).toEqual({ type: "updated", id })
    const deleted = Promise.withResolvers<unknown>()
    peer.onmessage = (event) => deleted.resolve(event.data)
    await store.delete(id)
    expect(await deleted.promise).toEqual({ type: "deleted", id })
  } finally {
    close()
    peer.close()
  }
})

it("keeps the previous entry until a refresh succeeds and retains empty formats", async () => {
  enableLocks()
  await runReportJob(job(async () => result, "new"))
  const before = store.getSnapshot().reports
  await runReportJob(
    job(async () => {
      throw new Error("Network unavailable")
    }, "refresh")
  )
  expect(store.getSnapshot().reports).toEqual(before)
  const controller = new AbortController()
  const outputs = {
    json: JSON.stringify({ media: { track: [{ "@type": "General", Format: "Matroska", CompleteName: "new.mkv" }] } }),
    text: "",
  }
  await runReportJob({
    ...job(async () => {
      controller.abort()
      return { url, outputs }
    }, "refresh"),
    signal: controller.signal,
  })
  expect(store.getSnapshot().reports).toEqual(before)
  await runReportJob(
    job(async () => {
      expect(store.getSnapshot().reports).toEqual(before)
      return { url, outputs }
    }, "refresh")
  )
  await store.list()
  expect(store.getSnapshot().reports).toMatchObject([{ id, status: "done", filename: "new.mkv", outputs }])
})

it("keeps the server's filename when the analysis fails", async () => {
  enableLocks()
  const events = [
    { type: "progress", stage: "waiting_for_first_byte", title: "Waiting", message: "Waiting", filename: "Movie.mkv" },
    { type: "progress", stage: "analysis_started", title: "Analyzing", message: "Reading" },
    { type: "error", error: { code: "CPU_BUDGET_EXCEEDED", message: "Analysis timed out.", retryable: false } },
  ]
  const body = events.map((event) => JSON.stringify({ requestId: "request", ...event }) + "\n").join("")
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(body, { headers: { "content-type": "application/x-ndjson" } }))
  const session = createBrowserAnalysisSession()
  const names = new Set<string | undefined>()
  session.subscribe(() => {
    const state = session.getSnapshot()
    if (state.phase === "analyzing" && state.progress) names.add(state.progress.filename)
  })
  const analyses = createAnalysisStore(session, () => id, [], runReportJob)
  const failed = Promise.withResolvers<void>()
  analyses.subscribe(() => {
    if (!analyses.getSnapshot().items.length) failed.resolve()
  })
  analyses.add("https://example.org/download.aspx?file=token")
  await failed.promise
  await store.list()
  expect([...names]).toEqual(["Movie.mkv"])
  expect(store.getSnapshot().reports).toMatchObject([{ id, status: "error", filename: "Movie.mkv" }])
  expect(fetchSpy).toHaveBeenCalledOnce()
  fetchSpy.mockRestore()
})
