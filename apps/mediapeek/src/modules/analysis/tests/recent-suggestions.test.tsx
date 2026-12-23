import { fireEvent, render, screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"

import { ReportRow } from "~/modules/reports/report-row"

import { MediaForm } from "../media-form"

const url = "https://example.org/movie.mp4?v=1"
const items: Array<{ url: string }> = []
vi.mock("@tanstack/react-router", () => ({ Link: "a", useNavigate: () => vi.fn() }))
vi.mock("../use-analysis", () => ({ useAnalysis: () => ({ snapshot: { items } }) }))
vi.mock("../use-clipboard-url", () => ({
  useClipboardUrl: () => ({ clipboardUrl: url, clipboardPermission: "granted" }),
}))

const failed = {
  id: "movie",
  filename: "movie.mp4",
  sourceUrl: "https://EXAMPLE.org:443/movie.mp4?v=1",
  status: "error" as const,
  failure: "Internal decoder error",
  outputs: {},
  analyzedAt: "2026-12-01",
  updatedAt: 0,
  recoveryCount: 0,
}

it("filters clipboard suggestions as history loads and entries are removed", () => {
  const history = { isLoading: false, error: null, reports: [] }
  const suggestion = () => screen.queryByRole("button", { name: "Analyze " + url })
  const { rerender } = render(<MediaForm history={{ ...history, isLoading: true }} />)
  expect(suggestion()).toBeNull()
  rerender(<MediaForm history={{ ...history, reports: [failed] }} />)
  expect(suggestion()).toBeNull()
  rerender(
    <MediaForm history={{ ...history, reports: [{ ...failed, sourceUrl: "https://example.org/movie.mp4?v=2" }] }} />
  )
  expect(suggestion()).toBeVisible()
  items.push({ url })
  rerender(<MediaForm history={history} />)
  expect(suggestion()).toBeNull()
  items.pop()
  rerender(<MediaForm history={history} />)
  expect(suggestion()).toBeVisible()
})

const enter = (value: string) => fireEvent.change(screen.getByLabelText("Media URL"), { target: { value } })

it("hides the clipboard suggestion while the input holds the same link", () => {
  render(<MediaForm history={{ isLoading: false, error: null, reports: [] }} />)
  const suggestion = () => screen.queryByRole("button", { name: "Analyze " + url })
  enter("https://example.org/other.mp4")
  expect(suggestion()).toBeVisible()
  enter(` ${url} `)
  expect(suggestion()).toBeNull()
  enter("")
  expect(suggestion()).toBeVisible()
})

it("shows a failure badge before the actions without exposing the error in history", () => {
  render(
    <ul>
      <ReportRow report={failed} onRerun={vi.fn()} onDelete={vi.fn()} onCompare={vi.fn()} />
    </ul>
  )
  expect(screen.getByText("Failed")).toAppearBefore(screen.getByLabelText("Actions for movie.mp4"))
  expect(screen.queryByText(failed.failure)).toBeNull()
})
