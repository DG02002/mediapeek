import { render, screen, fireEvent } from "@testing-library/react"
import { it, expect } from "vitest"

import { AnalysisProgressPanel } from "../analysis-progress-panel"

it("shows only measured segments and reveals details on demand", () => {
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
    .getAllByRole("button")
    .reduce(
      (sum, button) => sum + Number.parseFloat(button.parentElement!.style.getPropertyValue("--segment-width")),
      0
    )
  expect(used).toBeLessThan(100)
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
