import { act, render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, expect, it, vi } from "vitest"

import { ThemeProvider } from "~/components/theme-provider"

import { defaults } from "../diff-settings"
import { parseReportDiff } from "../parse-report-diff"
import type { ReportFiles } from "../parse-report-diff"
import ReportDiff from "../report-diff"

vi.mock("@pierre/diffs/react", () => ({
  Virtualizer: ({ children }: { children: ReactNode }) => (
    <section aria-label="Virtualized comparison">{children}</section>
  ),
  FileDiff: ({ fileDiff, options }: { fileDiff: { name: string }; options: { diffStyle?: string } }) => (
    <output>
      {fileDiff.name} {options.diffStyle}
    </output>
  ),
  MultiFileDiff: ({ newFile }: ReportFiles) => <output>Fallback {newFile.name}</output>,
}))

const workers: Array<ComparisonWorker> = []
class ComparisonWorker {
  onmessage?: (event: { data: ReturnType<typeof parseReportDiff> }) => void
  onerror?: () => void
  terminate = vi.fn()
  postMessage = vi.fn<(files: ReportFiles) => void>()
  constructor() {
    workers.push(this)
  }
}
afterEach(() => {
  workers.length = 0
  vi.unstubAllGlobals()
})
const lines = Array.from({ length: 5000 }, (_, i) => "Track " + String(i))
const oldFile = { name: "before.txt", contents: lines.join("\n") }
const newFile = { name: "after.txt", contents: lines.with(2000, "New track").join("\n") }
const view = (files: ReportFiles) => (
  <ThemeProvider>
    <ReportDiff {...files} />
  </ThemeProvider>
)

it("discards a superseded comparison and renders the current Pierre result", async () => {
  vi.stubGlobal("Worker", ComparisonWorker)
  const { rerender } = render(view({ oldFile, newFile }))
  expect(workers[0].postMessage).toHaveBeenCalledWith({ oldFile, newFile })
  const reversed = { oldFile: newFile, newFile: oldFile }
  rerender(view(reversed))
  expect(workers[0].terminate).toHaveBeenCalled()
  await act(async () => {
    workers[0].onmessage?.({ data: parseReportDiff({ oldFile, newFile }) })
  })
  expect(screen.queryByRole("status")).toBeNull()
  expect(screen.queryByLabelText("Virtualized comparison")).toBeNull()
  const diff = parseReportDiff(reversed)
  expect(diff.hunks).toMatchObject([{ additionLines: 1, deletionLines: 1, additionCount: 1, deletionCount: 1 }])
  await act(async () => {
    workers[1].onmessage?.({ data: diff })
  })
  expect(screen.getByLabelText("Virtualized comparison")).toHaveTextContent("before.txt")
  expect(workers[1].terminate).toHaveBeenCalled()
})

it("uses Pierre's file pair renderer when the worker fails", async () => {
  vi.stubGlobal("Worker", ComparisonWorker)
  render(view({ oldFile, newFile }))
  await act(async () => {
    workers[0].onerror?.()
  })
  expect(screen.getByLabelText("Virtualized comparison")).toHaveTextContent("Fallback after.txt")
})

it("changes the layout without starting another worker", async () => {
  vi.stubGlobal("Worker", ComparisonWorker)
  const { rerender } = render(view({ oldFile, newFile }))
  await act(async () => {
    workers[0].onmessage?.({ data: parseReportDiff({ oldFile, newFile }) })
  })
  rerender(
    <ThemeProvider>
      <ReportDiff oldFile={oldFile} newFile={newFile} settings={{ ...defaults, diffStyle: "unified" }} />
    </ThemeProvider>
  )
  expect(screen.getByLabelText("Virtualized comparison")).toHaveTextContent("after.txt unified")
  expect(workers).toHaveLength(1)
})

it("keeps the previous format visible until the next comparison is ready", async () => {
  vi.stubGlobal("Worker", ComparisonWorker)
  const { rerender } = render(
    view({ oldFile: { name: "before.json", contents: "1" }, newFile: { name: "after.json", contents: "2" } })
  )
  rerender(view({ oldFile, newFile }))
  expect(screen.getByText("Fallback after.json")).toBeVisible()
  await act(async () => {
    workers[0].onmessage?.({ data: parseReportDiff({ oldFile, newFile }) })
  })
  expect(screen.getByLabelText("Virtualized comparison")).toHaveTextContent("after.txt")
  expect(screen.queryByText("Fallback after.json")).toBeNull()
})
