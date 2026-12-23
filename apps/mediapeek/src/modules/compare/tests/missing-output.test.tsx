import "fake-indexeddb/auto"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { StrictMode, useSyncExternalStore } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { ThemeProvider } from "~/components/theme-provider"
import { ReportRow } from "~/modules/reports/report-row"
import { clearStoredReports, reportStorageStore } from "~/modules/reports/report-storage"
import type { StoredReport } from "~/modules/reports/report-storage"
import { createStoredSession } from "~/modules/reports/stored-session"

import { ReportCompare } from "../report-compare"

const search = vi.hoisted(() => ({ item: ["base", "target"], format: "text" }))
vi.mock("@tanstack/react-router", () => ({ Link: "a", useNavigate: () => vi.fn(), useSearch: () => search }))
vi.mock("@pierre/diffs/react", () => ({
  MultiFileDiff: ({ oldFile, newFile }: { oldFile: { contents: string }; newFile: { contents: string } }) => (
    <output aria-label="Compared text">{JSON.stringify([oldFile.contents, newFile.contents])}</output>
  ),
}))

const save = (id: string, outputs: StoredReport["outputs"] = { json: "{}" }, analyzedAt = "2026-01-01") =>
  reportStorageStore.save({
    id,
    status: "done",
    sourceUrl: "https://example.org/" + id,
    filename: id,
    analyzedAt,
    outputs,
  })
const success = (text: string) => Response.json({ success: true, requestId: "one", results: { text } })
const fetchMock = vi.fn<typeof fetch>()
beforeEach(() => vi.stubGlobal("fetch", fetchMock.mockReset()))
afterEach(async () => {
  vi.unstubAllGlobals()
  await clearStoredReports()
})

function SavedComparison() {
  const { reports } = useSyncExternalStore(reportStorageStore.subscribe, reportStorageStore.getSnapshot)
  const base = reports.find(({ id }) => id === "base")
  return base && <ReportCompare baseReport={base} reports={reports} onClose={vi.fn()} />
}
const compare = () =>
  render(
    <StrictMode>
      <ThemeProvider>
        <SavedComparison />
      </ThemeProvider>
    </StrictMode>
  )

async function textSaved(id: string) {
  const done = Promise.withResolvers<void>()
  const check = () => {
    const saved = reportStorageStore.getSnapshot().reports.find((row) => row.id === id)
    if (saved?.outputs.text !== undefined) done.resolve()
  }
  const stop = reportStorageStore.subscribe(check)
  check()
  await done.promise
  stop()
}

it("reads each missing format in turn, compares it and saves it, including empty text", async () => {
  await save("base")
  await save("target")
  const second = Promise.withResolvers<Response>()
  const secondStarted = Promise.withResolvers<void>()
  fetchMock.mockImplementation(async (_input, init) => {
    if (!String(init?.body).includes("target")) return success("")
    secondStarted.resolve()
    return second.promise
  })
  compare()
  expect(screen.getByText("Loading text with full details…")).toBeVisible()
  expect(screen.getByRole("tab", { name: "JSON" })).toBeEnabled()
  expect(fetchMock.mock.calls.every(([, init]) => String(init?.body).includes("base"))).toBe(true)
  await act(() => textSaved("base"))
  await secondStarted.promise
  expect(screen.getByText(/target doesn’t have this version saved yet/)).toBeVisible()
  await act(async () => {
    second.resolve(success("after"))
    await textSaved("target")
  })
  await act(() => vi.dynamicImportSettled())
  expect(screen.getByLabelText("Compared text").textContent).toBe(JSON.stringify(["", "after"]))
  await act(() => reportStorageStore.list())
  const rows = reportStorageStore.getSnapshot().reports
  expect(rows.find(({ id }) => id === "base")?.outputs).toEqual({ json: "{}", text: "" })
  expect(rows.find(({ id }) => id === "target")?.outputs).toEqual({ json: "{}", text: "after" })
})

it("shows why a format could not load and retries only when asked", async () => {
  await save("base", { json: "{}", text: "before" })
  const target = await save("target")
  const failure = {
    success: false,
    requestId: "one",
    error: { code: "VALIDATION_FAILED", message: "Access denied.", retryable: false },
  }
  fetchMock.mockImplementation(async () => Response.json(failure, { status: 400 }))
  compare()
  await act(async () => {
    await expect(createStoredSession(target).output("text")).rejects.toThrow("Access denied.")
  })
  expect(screen.getByRole("alert")).toHaveTextContent("Couldn’t load text with full details for target")
  expect(screen.getByRole("alert")).toHaveTextContent("Access denied.")
  const calls = fetchMock.mock.calls.length
  fetchMock.mockImplementation(async () => success("after"))
  fireEvent.click(screen.getByRole("button", { name: "Retry" }))
  await act(() => textSaved("target"))
  await act(() => vi.dynamicImportSettled())
  expect(fetchMock.mock.calls.length).toBeGreaterThan(calls)
  expect(screen.getByLabelText("Compared text").textContent).toBe(JSON.stringify(["before", "after"]))
})

it("does not reuse or save text from before a refresh", async () => {
  const before = await save("movie")
  fetchMock.mockImplementation(async () => success("old"))
  const session = createStoredSession(before)
  expect(await session.output("text")).toBe("old")
  const after = await save("movie", { json: "{}" }, "2026-01-02")
  fetchMock.mockImplementation(async () => success("new"))
  expect(await session.output("normalText").catch(() => "missing")).toBe("missing")
  expect(reportStorageStore.getSnapshot().reports[0].outputs).toEqual({ json: "{}" })
  expect(await createStoredSession(after).output("text")).toBe("new")
  expect(reportStorageStore.getSnapshot().reports[0].outputs).toEqual({ json: "{}", text: "new" })
})

it("cancels the request for a format when its Recent row is removed", async () => {
  const report = await save("movie")
  const started = Promise.withResolvers<AbortSignal>()
  fetchMock.mockImplementation(
    (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init!.signal!
        signal.addEventListener("abort", () => reject(signal.reason), { once: true })
        started.resolve(signal)
      })
  )
  const { unmount } = render(
    <StrictMode>
      <ul>
        <ReportRow report={report} onCompare={vi.fn()} onDelete={vi.fn()} onRerun={vi.fn()} />
      </ul>
    </StrictMode>
  )
  fireEvent.click(screen.getByLabelText("Actions for movie"))
  fireEvent.click(screen.getByText("Copy"))
  fireEvent.click(screen.getByLabelText("Copy Text"))
  const signal = await started.promise
  expect(signal.aborted).toBe(false)
  unmount()
  expect(signal.aborted).toBe(true)
  expect(reportStorageStore.getSnapshot().reports[0].outputs).toEqual({ json: "{}" })
})

it("shows the loading status on the Recent row and clears it when the format is ready", async () => {
  const report = await save("movie")
  const response = Promise.withResolvers<Response>()
  fetchMock.mockImplementation(() => response.promise)
  const copied = Promise.withResolvers<string>()
  vi.stubGlobal(
    "navigator",
    Object.create(navigator, { clipboard: { value: { writeText: async (text: string) => copied.resolve(text) } } })
  )
  render(
    <ul>
      <ReportRow report={report} onCompare={vi.fn()} onDelete={vi.fn()} onRerun={vi.fn()} />
    </ul>
  )
  const row = within(screen.getByRole("listitem"))
  expect(row.getByRole("status")).toBeEmptyDOMElement()
  fireEvent.click(screen.getByLabelText("Actions for movie"))
  fireEvent.click(screen.getByText("Copy"))
  fireEvent.click(screen.getByLabelText("Copy Text"))
  expect(row.getByText("Loading Text")).toAppearBefore(row.getByLabelText("Actions for movie"))
  await act(async () => {
    response.resolve(success("ready"))
    expect(await copied.promise).toBe("ready")
  })
  expect(row.queryByText("Loading Text")).toBeNull()
})

it("offers formats that are not saved yet from Recent", async () => {
  const report = await save("movie")
  render(
    <ul>
      <ReportRow report={report} onCompare={vi.fn()} onDelete={vi.fn()} onRerun={vi.fn()} />
    </ul>
  )
  fireEvent.click(screen.getByLabelText("Actions for movie"))
  fireEvent.click(screen.getByText("Copy"))
  expect(screen.getByLabelText("Copy Text")).toBeEnabled()
})
