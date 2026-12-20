import { render, screen, fireEvent } from "@testing-library/react"
import { it, expect, vi } from "vitest"

import { ReportCompare } from "../report-compare"
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => ({ item: ["base", "target"], format: "text" }),
}))
const selectors = () => screen.getAllByRole("combobox")
it("swaps the editable selector together with the report it controls", () => {
  const base = {
    id: "base",
    sourceUrl: "https://example.com/a",
    filename: "a",
    analyzedAt: "2026",
    outputs: { text: "before" },
  }
  const target = {
    ...base,
    id: "target",
    filename: "b",
    outputs: { text: "after" },
  }
  render(
    <ReportCompare
      baseReport={base}
      reports={[base, target]}
      onClose={vi.fn()}
    />
  )
  expect(selectors()[0]).toHaveValue("base")
  expect(selectors()[1]).toHaveValue("target")
  fireEvent.click(screen.getByRole("button", { name: "Swap compare sides" }))
  expect(selectors()[0]).toHaveValue("target")
  expect(selectors()[0]).toBeEnabled()
  expect(selectors()[1]).toHaveValue("base")
  expect(selectors()[1]).toBeDisabled()
})
