import { fireEvent, render, screen, within } from "@testing-library/react"
import { expect, it, vi } from "vitest"

import DemoReport from "./demo-report"

vi.mock("@tanstack/react-router", () => ({ Link: "a" }))

it.each(["normal", "full"])("shows the %s sample outputs without requesting an analysis", (detail) => {
  localStorage.setItem("textDetail", detail)
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected analysis"))
  try {
    render(<DemoReport />)
    expect(screen.queryByRole("img", { name: /lossless badge/i })).toBeNull()
    expect(document.querySelector("[data-media-actions]")).toBeNull()
    const views = within(screen.getByRole("tablist", { name: "Sample view" }))
    fireEvent.click(views.getByRole("tab", { name: "JSON" }))
    expect(screen.getByLabelText("JSON output")).toHaveTextContent('"Format": "HEVC"')
    expect(screen.getByLabelText("JSON output")).toHaveTextContent('"Format": "E-AC-3"')
    fireEvent.click(views.getByRole("tab", { name: "Text" }))
    expect(screen.getByLabelText("Text output")).toHaveTextContent("3 840 pixels")
    fireEvent.click(views.getByRole("tab", { name: "Default" }))
    expect(screen.getByRole("heading", { name: "Container" })).toBeVisible()
    expect(fetchSpy).not.toHaveBeenCalled()
  } finally {
    fetchSpy.mockRestore()
    localStorage.removeItem("textDetail")
  }
})
