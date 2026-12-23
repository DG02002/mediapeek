import { render, screen, fireEvent } from "@testing-library/react"
import { it, expect } from "vitest"

import { AnalysisProgressPanel } from "../analysis-progress-panel"

it("sizes measured segments by duration and reveals details on demand", () => {
  const progress = {
    title: "Reading",
    message: "Loading",
    stage: "remote_seek_fetch_started" as const,
    timings: { connect: 100, read: 200, inspect: 650, seek: 50 },
  }
  const { rerender } = render(<AnalysisProgressPanel progress={progress} />)
  expect(screen.queryByText(/Step /)).toBeNull()
  expect(screen.queryByText(/MediaInfo requested/)).toBeNull()
  const used = screen
    .getAllByRole("button", { name: /ms$/ })
    .reduce(
      (sum, button) => sum + Number.parseFloat(button.parentElement!.style.getPropertyValue("--segment-width")),
      0
    )
  expect(used).toBeLessThan(100)
  expect(screen.getByRole("button", { name: "Prepare metadata, Pending" })).toBeVisible()
  fireEvent.click(screen.getByRole("button", { name: "Read more data, 50 ms" }))
  expect(screen.getByText(/MediaInfo requested/)).toBeInTheDocument()
  rerender(<AnalysisProgressPanel timings={{ connect: 100, read: 200, inspect: 650, report: 50 }} />)
  expect(screen.getByText("Analysis info")).toBeInTheDocument()
  expect(screen.getByText("1.00 s")).toBeInTheDocument()
  expect(
    screen
      .getByRole("button", { name: "Analyze tracks, 650 ms" })
      .parentElement?.style.getPropertyValue("--segment-width")
  ).toBe("65%")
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
  const connect = screen.getByRole("button", { name: "Connect to source, 112 ms" })
  expect(connect).toHaveAccessibleDescription("Failed")
  expect(connect.parentElement?.style.getPropertyValue("--segment-width")).toBe("25%")
  expect(screen.getByRole("button", { name: "Read file header, Not run" })).toBeInTheDocument()
  rerender(<AnalysisProgressPanel timings={{ connect: 182, read: 324 }} failed="read" />)
  expect(screen.getByRole("button", { name: "Read file header, 324 ms" })).toHaveAccessibleDescription("Failed")
  expect(screen.getByRole("button", { name: "Analyze tracks, Not run" })).toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Prepare metadata, Not run" })).toBeInTheDocument()
  expect(Number.parseFloat(connect.parentElement!.style.getPropertyValue("--segment-width"))).toBeCloseTo(
    (182 / 506) * 50
  )
  fireEvent.click(screen.getByRole("button", { name: "Analyze tracks, Not run" }))
  expect(screen.getByText("Not run")).toBeInTheDocument()
  expect(screen.getByText("506 ms")).toBeInTheDocument()
})
