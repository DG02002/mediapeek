import { render, screen, fireEvent, act, renderHook } from "@testing-library/react"
import { it, expect, vi } from "vitest"

import { MediaView } from "~/components/media-view"
import { exportMediaReportAsPng } from "~/components/media-view/media-export"
import { uploadToPrivateBin } from "~/modules/share/privatebin"
import { useMediaActions } from "~/modules/share/use-media-actions"

import { ReportCompare, validateCompareSearch } from "../report-compare"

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
  expect(screen.getByRole("radio", { name: "Text" })).toBeChecked()
  expect(screen.getByRole("radio", { name: "JSON" })).toHaveAttribute("aria-disabled", "true")
  expect(selectors()[0]).toHaveTextContent("a · 2026")
  expect(selectors()[1]).toHaveTextContent("b · 2026")
  fireEvent.click(screen.getByRole("button", { name: "Swap compare sides" }))
  expect(selectors()[0]).toHaveTextContent("b · 2026")
  expect(selectors()[0]).toBeEnabled()
  expect(selectors()[1]).toHaveTextContent("a · 2026")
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
  try {
    const json = JSON.stringify({ media: { track: [{ "@type": "Audio", Format: "AAC" }] } })
    const { unmount } = render(<MediaView stored url="https://example.org/audio.aac" data={{ json, text: "" }} />)
    fireEvent.click(screen.getByLabelText("Options"))
    expect(screen.queryByText("Copy XML")).toBeNull()
    expect(screen.getByText("Copy Text")).toBeEnabled()
    fireEvent.click(screen.getByRole("switch", { name: "View as Text" }))
    expect(screen.getByText("Text output is empty")).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
    unmount()
  } finally {
    fetchSpy.mockRestore()
  }
})

it("accepts only report IDs and supported formats from search params", () => {
  expect(validateCompareSearch({ item: {}, format: 1 })).toEqual({ item: [] })
  expect(validateCompareSearch({ item: "base", format: "html" })).toEqual({ item: ["base"] })
  expect(validateCompareSearch({ item: [1, "base", null, "other", "extra"], format: "json" })).toEqual({
    item: ["base", "other"],
    format: "json",
  })
})

vi.mock("~/components/media-view/media-export", () => ({ exportMediaReportAsPng: vi.fn() }))

const report = {
  json: JSON.stringify({ media: { track: [{ "@type": "General", Format: "MPEG-4", CompleteName: "movie.mp4" }] } }),
}
it("shows the current share URL in a controlled read-only field", async () => {
  const url = "https://example.org/paste"
  vi.mocked(uploadToPrivateBin).mockResolvedValueOnce({ url, deleteUrl: "unused" })
  const { rerender } = render(<MediaView stored url="https://example.org/movie.mp4" data={report} />)
  fireEvent.click(screen.getByLabelText("Options"))
  await act(async () => {
    fireEvent.click(screen.getByText("Share JSON"))
  })
  const field = screen.getByRole("textbox", { name: "Link" })
  expect(field).toHaveValue(url)
  expect(field).toHaveAttribute("readonly")
  expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute("href", url)
  rerender(<MediaView stored url="https://example.org/another.mp4" data={report} />)
  fireEvent.click(screen.getByLabelText("Options"))
  expect(screen.queryByRole("textbox", { name: "Link" })).toBeNull()
  expect(screen.getByText("Share JSON")).toBeEnabled()
})

it("mounts the requested theme only during capture and cleans up a failed export", async () => {
  const pending = Promise.withResolvers<void>()
  const capture = vi.mocked(exportMediaReportAsPng).mockReturnValueOnce(pending.promise)
  const theme = document.documentElement.className
  render(<MediaView stored url="https://example.org/movie.mp4" data={report} />)
  expect(screen.queryByText("MediaPeek metadata report")).toBeNull()
  fireEvent.click(screen.getByLabelText("Options"))
  fireEvent.click(screen.getByText("Export dark PNG"))
  const [{ element }] = capture.mock.calls[0]
  expect(element).toBeInTheDocument()
  expect(element).toHaveClass("dark")
  expect(document.documentElement.className).toBe(theme)
  await act(async () => {
    pending.reject(new Error("capture failed"))
  })
  expect(element).not.toBeInTheDocument()
  expect(document.documentElement.className).toBe(theme)
})

it("distinguishes missing stored text from an empty response", () => {
  render(<MediaView stored url="https://example.org/movie.mp4" data={report} />)
  fireEvent.click(screen.getByLabelText("Options"))
  fireEvent.click(screen.getByRole("switch", { name: "View as Text" }))
  expect(screen.getByText("Text output unavailable")).toBeInTheDocument()
})
it("shows a warning for partial reads and a separate error for invalid metadata", () => {
  const { rerender } = render(
    <MediaView stored url="https://example.org/movie.mp4" data={report} warnings={["source_range_unsupported"]} />
  )
  expect(screen.getByRole("alert")).toHaveTextContent("Analysis warning")
  rerender(<MediaView stored url="https://example.org/movie.mp4" data={{ json: "{" }} />)
  expect(screen.getByRole("alert")).toHaveTextContent("Analysis Error")
})
