import { render, screen, fireEvent } from "@testing-library/react"
import { it, expect } from "vitest"

import { AnalysisProgressPanel } from "../analysis-progress-panel"

const width = (name: string) =>
  Number.parseFloat(screen.getByRole("button", { name }).parentElement!.style.getPropertyValue("--segment-width"))

const edge = () =>
  screen
    .getAllByRole("button", { name: / m?s$/ })
    .reduce(
      (sum, button) => sum + Number.parseFloat(button.parentElement!.style.getPropertyValue("--segment-width")),
      0
    )

const running = (stage: "analysis_started" | "remote_seek_fetch_started", timings: Record<string, number>) => (
  <AnalysisProgressPanel progress={{ title: "Reading", message: "Loading", stage, timings }} />
)

it("sizes measured segments by duration and reveals details on demand", () => {
  const { rerender } = render(
    running("remote_seek_fetch_started", { connect: 1000, read: 200, inspect: 800, seek: 2000 })
  )
  expect(screen.queryByText(/MediaInfo requested/)).toBeNull()
  expect(width("Read more data, 2.0 s")).toBeCloseTo(2 * width("Connect to source, 1.00 s"))
  expect(screen.getByText("4.0 s")).toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Still to come" })).toHaveAccessibleDescription("Prepare metadata")
  fireEvent.click(screen.getByRole("button", { name: "Read more data, 2.0 s" }))
  expect(screen.getByText(/MediaInfo requested/)).toBeInTheDocument()
  rerender(<AnalysisProgressPanel timings={{ connect: 100, read: 200, inspect: 650, report: 50 }} />)
  expect(screen.getByText("Analysis info")).toBeInTheDocument()
  expect(screen.getByText("1.00 s")).toBeInTheDocument()
  expect(width("Analyze tracks, 650 ms")).toBe(65)
  expect(screen.queryByRole("button", { name: "Still to come" })).toBeNull()
})

it("keeps the edge in place when a new step starts and moves it forward with time", () => {
  const { rerender } = render(running("analysis_started", { connect: 1500, read: 500, inspect: 0 }))
  const before = edge()
  rerender(running("remote_seek_fetch_started", { connect: 1500, read: 500, inspect: 0, seek: 0 }))
  expect(edge()).toBeCloseTo(before)
  rerender(running("remote_seek_fetch_started", { connect: 1500, read: 500, inspect: 0, seek: 4000 }))
  expect(edge()).toBeGreaterThan(before)
  rerender(running("remote_seek_fetch_started", { connect: 1500, read: 500, inspect: 0, seek: 60_000 }))
  expect(edge()).toBeLessThan(100)
})

it("marks warnings and failures on the affected checkpoint", () => {
  const props = { timings: { connect: 100, read: 200 } }
  const { rerender } = render(<AnalysisProgressPanel {...props} warnings={["source_range_unsupported"]} />)
  const read = screen.getByRole("button", { name: "Read file header, 200 ms" })
  expect(read).toHaveAccessibleDescription("Needs attention")
  rerender(<AnalysisProgressPanel {...props} failed="read" />)
  expect(read).toHaveAccessibleDescription("Failed")
})

it("leaves unattempted stages empty when analysis fails", () => {
  const { rerender } = render(<AnalysisProgressPanel timings={{ connect: 112 }} failed="connect" />)
  expect(screen.getByRole("button", { name: "Connect to source, 112 ms" })).toHaveAccessibleDescription("Failed")
  expect(screen.getByRole("button", { name: "Not run" })).toHaveAccessibleDescription(
    "Read file header, Analyze tracks, Prepare metadata"
  )
  rerender(<AnalysisProgressPanel timings={{ connect: 182, read: 324 }} failed="read" />)
  expect(screen.getByRole("button", { name: "Read file header, 324 ms" })).toHaveAccessibleDescription("Failed")
  expect(width("Connect to source, 182 ms") / width("Read file header, 324 ms")).toBeCloseTo(182 / 324)
  fireEvent.click(screen.getByRole("button", { name: "Not run" }))
  expect(screen.getByText("Analyze tracks, Prepare metadata")).toBeInTheDocument()
  expect(screen.getByText("506 ms")).toBeInTheDocument()
})
