import { render, screen, fireEvent, act, renderHook } from "@testing-library/react"
import { it, expect, vi } from "vitest"

import { MediaView } from "~/components/media-view"
import { exportMediaReportAsPng } from "~/components/media-view/media-export"
import { ThemeProvider } from "~/components/theme-provider"
import { uploadToPrivateBin } from "~/modules/share/privatebin"
import { useMediaActions } from "~/modules/share/use-media-actions"

import { ReportCompare, validateCompareSearch } from "../report-compare"

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => ({ item: ["base", "target"], format: "text" }),
}))
vi.mock("@pierre/diffs/react", () => ({
  MultiFileDiff: ({ oldFile, newFile }: { oldFile: { contents: string }; newFile: { contents: string } }) => (
    <output aria-label="Compared text">{JSON.stringify([oldFile.contents, newFile.contents])}</output>
  ),
}))
it.each([
  ["empty output", "", "after"],
  ["line endings and blank lines", "one\r\n\r\ntwo\n", "one\nthree\n"],
  ["repeated lines", "audio\naudio\nvideo", "audio\nvideo\naudio"],
])("preserves %s when swapping the reports sent to Pierre", async (_, before, after) => {
  const base = {
    id: "base",
    status: "done" as const,
    updatedAt: 0,
    recoveryCount: 0,
    sourceUrl: "https://example.com/a",
    filename: "a",
    analyzedAt: "2026",
    outputs: { text: before },
  }
  const target = { ...base, id: "target", filename: "b", outputs: { text: after } }
  render(
    <ThemeProvider>
      <ReportCompare baseReport={base} reports={[base, target]} onClose={vi.fn()} />
    </ThemeProvider>
  )
  await act(() => vi.dynamicImportSettled())
  expect(screen.getByLabelText("Compared text").textContent).toBe(JSON.stringify([before, after]))
  expect(screen.getByRole("radio", { name: "Text" })).toBeChecked()
  expect(screen.getByRole("radio", { name: "JSON" })).toHaveAttribute("aria-disabled", "true")
  const selected = screen.getByRole("heading", { name: "a" })
  const picker = screen.getByRole("combobox", { name: "Compare with" })
  expect(selected).toAppearBefore(picker)
  expect(picker).toHaveTextContent("b")
  fireEvent.click(screen.getByRole("button", { name: "Swap compare sides" }))
  expect(screen.getByRole("combobox", { name: "Compare with" })).toAppearBefore(
    screen.getByRole("heading", { name: "a" })
  )
  expect(screen.getByLabelText("Compared text").textContent).toBe(JSON.stringify([after, before]))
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
    fireEvent.click(screen.getByText("Copy"))
    expect(screen.queryByRole("menuitem", { name: "Copy XML" })).toBeNull()
    expect(screen.getByRole("menuitem", { name: "Copy Text" })).toBeEnabled()
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "View as text" }))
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
  fireEvent.click(screen.getByText("Share"))
  await act(async () => {
    fireEvent.click(screen.getByRole("menuitem", { name: "Share JSON" }))
  })
  const field = screen.getByRole("textbox", { name: "Link" })
  expect(field).toHaveValue(url)
  expect(field).toHaveAttribute("readonly")
  expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute("href", url)
  rerender(<MediaView stored url="https://example.org/another.mp4" data={report} />)
  fireEvent.click(screen.getByLabelText("Options"))
  expect(screen.queryByRole("textbox", { name: "Link" })).toBeNull()
  expect(screen.getByText("Share")).toBeEnabled()
})

it("mounts the requested theme only during capture and cleans up a failed export", async () => {
  const pending = Promise.withResolvers<void>()
  const capture = vi.mocked(exportMediaReportAsPng).mockReturnValueOnce(pending.promise)
  const theme = document.documentElement.className
  render(<MediaView stored url="https://example.org/movie.mp4" data={report} />)
  expect(screen.queryByText("MediaPeek metadata report")).toBeNull()
  fireEvent.click(screen.getByLabelText("Options"))
  fireEvent.click(screen.getByText("Export PNG"))
  fireEvent.click(screen.getByText("Dark"))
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
  fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "View as text" }))
  expect(screen.getByText("Text output unavailable")).toBeInTheDocument()
})
it("shows a warning for partial reads and a separate error for invalid metadata", () => {
  const { rerender } = render(
    <MediaView
      stored
      url="https://example.org/movie.mp4"
      data={report}
      timings={{ connect: 100 }}
      warnings={["source_range_unsupported"]}
    />
  )
  const timeline = screen.getByText("Analysis info")
  const warning = screen.getByRole("alert")
  expect(warning).toHaveTextContent("Partial report")
  expect(screen.getByRole("heading", { level: 1 })).toAppearBefore(timeline)
  expect(timeline).toAppearBefore(warning)
  expect(warning).toAppearBefore(screen.getByRole("heading", { name: "Container" }))
  rerender(<MediaView stored url="https://example.org/movie.mp4" data={{ json: "{" }} />)
  const alert = screen.getByRole("alert")
  expect(alert).toHaveTextContent("Couldn’t read the report")
  expect(alert.firstElementChild?.tagName).toBe("svg")
})

it("combines partial archive notices and explains size and bitrate separately", () => {
  const json = JSON.stringify({
    media: {
      track: [
        {
          "@type": "General",
          Format: "Matroska",
          Archive_Name: "Collection.tar",
          Archive_Sizing_Status: "estimated",
          FileSize_String: "62.9 GiB",
        },
        { "@type": "Video", BitRate_String: "84.5 Mb/s" },
      ],
    },
  })
  render(
    <MediaView
      stored
      url="https://example.org/Collection.tar"
      data={{ json }}
      warnings={["source_range_unsupported", "archive_entry_truncated"]}
    />
  )
  const notice = screen.getByRole("alert")
  expect(notice).toHaveTextContent("start of the archive")
  expect(notice).toHaveTextContent("4 MiB")
  expect(notice.querySelectorAll("p")).toHaveLength(1)
  fireEvent.click(screen.getByLabelText("About the estimated file size"))
  expect(screen.getByText(/estimated size of the media file/)).toBeInTheDocument()
  fireEvent.click(screen.getByLabelText("About the estimated bitrate"))
  expect(screen.getByText(/average bitrate may be/)).toBeInTheDocument()
})
