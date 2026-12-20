import { render, screen, fireEvent } from "@testing-library/react"
import { renderHook } from "@testing-library/react"
import { it, expect, vi } from "vitest"

import { MediaView } from "~/components/media-view"
import { uploadToPrivateBin } from "~/modules/share/privatebin"
import { useMediaActions } from "~/modules/share/use-media-actions"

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
  const target = { ...base, id: "target", filename: "b", outputs: { text: "after" } }
  render(<ReportCompare baseReport={base} reports={[base, target]} onClose={vi.fn()} />)
  expect(selectors()[0]).toHaveValue("base")
  expect(selectors()[1]).toHaveValue("target")
  fireEvent.click(screen.getByRole("button", { name: "Swap compare sides" }))
  expect(selectors()[0]).toHaveValue("target")
  expect(selectors()[0]).toBeEnabled()
  expect(selectors()[1]).toHaveValue("base")
  expect(selectors()[1]).toBeDisabled()
})

vi.mock("~/modules/share/privatebin", () => ({ uploadToPrivateBin: vi.fn() }))
it("scopes a share link to one report even when URLs match", async () => {
  const upload = vi.mocked(uploadToPrivateBin)
  upload
    .mockResolvedValueOnce({ deleteUrl: "unused", url: "first" })
    .mockResolvedValueOnce({ deleteUrl: "unused", url: "second" })
  const { result, rerender } = renderHook(
    ({ session }) => useMediaActions({ session, url: "https://example.org/movie", data: { text: "" } }),
    { initialProps: { session: { output: async () => "" } } }
  )
  const share = () => result.current.getShareUrl("text", "Text")
  expect(await share()).toBe("first")
  expect(await share()).toBe("first")
  rerender({ session: { output: async () => "" } })
  expect(await share()).toBe("second")
  expect(upload).toHaveBeenCalledTimes(2)
})

it("offers only saved formats and renders an empty text result without fetching", () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch")
  const dialog = HTMLDialogElement.prototype
  const original = { showModal: dialog.showModal, close: dialog.close }
  Object.assign(dialog, { showModal: vi.fn(), close: vi.fn() })
  try {
    const json = JSON.stringify({ media: { track: [{ "@type": "Audio", Format: "AAC" }] } })
    const { container, unmount } = render(
      <MediaView stored url="https://example.org/audio.aac" data={{ json, text: "" }} />
    )
    fireEvent.click(screen.getByLabelText("Options"))
    expect(screen.queryByText("Copy XML")).toBeNull()
    expect(screen.getByText("Copy Text")).toBeEnabled()
    fireEvent.click(screen.getByLabelText("View as Text"))
    expect(container.querySelector("pre")).toBeEmptyDOMElement()
    expect(fetchSpy).not.toHaveBeenCalled()
    unmount()
  } finally {
    for (const key of ["showModal", "close"] as const) {
      if (typeof original[key] === "function") Object.assign(dialog, { [key]: original[key] })
      else Reflect.deleteProperty(dialog, key)
    }
    fetchSpy.mockRestore()
  }
})
