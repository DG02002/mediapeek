import "fake-indexeddb/auto"
import { render, screen, fireEvent, act, renderHook } from "@testing-library/react"
import { it, expect, vi } from "vitest"

import { MediaView } from "~/components/media-view"
import { exportMediaReportAsPng } from "~/components/media-view/media-export"
import { toast } from "~/components/notifications"
import { ThemeProvider } from "~/components/theme-provider"
import master from "~/dev/fixtures/master.json"
import { ReportRow } from "~/modules/reports/report-row"
import { reportStorageStore } from "~/modules/reports/report-storage"
import { uploadToPrivateBin } from "~/modules/share/privatebin"
import { useMediaActions } from "~/modules/share/use-media-actions"

import { validateCompareSearch } from "../compare-search"
import { ReportCompare } from "../report-compare"

const search = vi.hoisted(() => ({ item: ["base", "target"], format: "text" }))
vi.mock("@tanstack/react-router", () => ({ Link: "a", useNavigate: () => vi.fn(), useSearch: () => search }))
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
  expect(screen.getByRole("tab", { name: "Text", selected: true })).toBeVisible()
  expect(screen.getByRole("tab", { name: "JSON" })).toBeEnabled()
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
  upload.mockResolvedValueOnce({ url: "first" }).mockResolvedValueOnce({ url: "second" })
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

it("tells the visitor why a format could not be generated", async () => {
  const message = "Wait one minute, then try again."
  const session = { output: () => Promise.reject(new Error(message)) }
  const error = vi.spyOn(toast, "error")
  const { result } = renderHook(() => useMediaActions({ session, url: "https://example.org/movie", data: {} }))
  await result.current.getShareUrl("text", "Text").catch(() => undefined)
  expect(error).toHaveBeenCalledWith(
    "Couldn’t load text with full details",
    expect.objectContaining({ description: message })
  )
  error.mockRestore()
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
    fireEvent.click(screen.getByText("View as"))
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Text" }))
    expect(screen.getByRole("status")).toHaveTextContent("MediaInfo returned no text for this file")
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
it("shows and copies the full share URL without an input or a redundant close button", async () => {
  const url = "https://privatebin.net/?0123456789abcdef#" + "A".repeat(44)
  vi.mocked(uploadToPrivateBin).mockResolvedValueOnce({ url })
  const { rerender } = render(<MediaView stored url="https://example.org/movie.mp4" data={report} />)
  fireEvent.click(screen.getByLabelText("Options"))
  fireEvent.click(screen.getByText("Share"))
  await act(async () => {
    fireEvent.click(screen.getByRole("menuitem", { name: "Share JSON" }))
  })
  expect(screen.getByRole("alertdialog", { name: "Share JSON" })).toBeVisible()
  expect(screen.getByText(url)).toBeVisible()
  expect(screen.queryByRole("textbox")).toBeNull()
  expect(screen.getByRole("button", { name: "Close" })).toBeEnabled()
  const writeText = vi.fn().mockResolvedValue(undefined)
  const success = vi.spyOn(toast, "success")
  vi.stubGlobal("navigator", Object.create(navigator, { clipboard: { value: { writeText } } }))
  try {
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy link" }))
    })
    expect(writeText).toHaveBeenCalledWith(url)
    expect(screen.getByText("Link copied")).toHaveAttribute("role", "status")
    expect(success).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
    success.mockRestore()
  }
  expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute("href", url)
  rerender(<MediaView stored url="https://example.org/another.mp4" data={report} />)
  fireEvent.click(screen.getByLabelText("Options"))
  expect(screen.queryByText(url)).toBeNull()
  expect(screen.getByText("Share")).toBeEnabled()
})

it("previews a branded PNG locally and keeps the selected theme and size after a failed download", async () => {
  const pending = Promise.withResolvers<void>()
  const capture = vi.mocked(exportMediaReportAsPng).mockReturnValueOnce(pending.promise)
  const theme = document.documentElement.className
  render(<MediaView stored url="https://example.org/movie.mp4" data={report} />)
  expect(screen.queryByText("MediaPeek metadata")).toBeNull()
  fireEvent.click(screen.getByLabelText("Options"))
  fireEvent.click(screen.getByText("Download PNG"))
  expect(screen.getByText("MediaPeek")).toBeInTheDocument()
  expect(screen.getByRole("radio", { name: "1×" })).toBeChecked()
  expect(screen.queryByRole("radio", { name: "4×" })).toBeNull()
  expect(screen.getByText("2240 px")).toBeVisible()
  fireEvent.click(screen.getByRole("radio", { name: "Dark" }))
  fireEvent.click(screen.getByRole("radio", { name: "2×" }))
  expect(screen.getByText("4480 px")).toBeVisible()
  expect(capture).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button", { name: "Download" }))
  expect(capture).toHaveBeenCalledWith(expect.objectContaining({ theme: "dark", scale: 4 }))
  const [{ element }] = capture.mock.calls[0]
  expect(element).toBeInTheDocument()
  expect(element).toHaveClass("dark")
  expect(document.documentElement.className).toBe(theme)
  await act(async () => {
    pending.reject(new Error("capture failed"))
  })
  expect(element).toBeInTheDocument()
  expect(screen.getByRole("alert")).toHaveTextContent("capture failed")
  expect(document.documentElement.className).toBe(theme)
})

it("distinguishes missing stored text from an empty response", () => {
  render(<MediaView stored url="https://example.org/movie.mp4" data={report} />)
  fireEvent.click(screen.getByLabelText("Options"))
  fireEvent.click(screen.getByText("View as"))
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Text" }))
  expect(screen.getByText("No text saved for this report")).toBeInTheDocument()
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
  expect(warning).toHaveTextContent("Some details may be missing")
  expect(screen.getByRole("heading", { level: 1 })).toAppearBefore(timeline)
  expect(timeline).toAppearBefore(warning)
  expect(warning).toAppearBefore(screen.getByRole("heading", { name: "Container" }))
  rerender(<MediaView stored url="https://example.org/movie.mp4" data={{ json: "{" }} />)
  const alert = screen.getByRole("alert")
  expect(alert).toHaveTextContent("Couldn’t read the metadata")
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

function openRecentMenu(canCompare = true) {
  render(
    <ul>
      <ReportRow
        report={{
          id: "movie",
          filename: "movie.mp4",
          sourceUrl: "https://example.org/movie.mp4?quality=hd#clip",
          status: "done",
          updatedAt: 0,
          recoveryCount: 0,
          analyzedAt: "2026",
          outputs: { json: master.json, text: "" },
        }}
        onCompare={canCompare ? vi.fn() : undefined}
        onDelete={vi.fn()}
        onRerun={vi.fn()}
      />
    </ul>
  )
  expect(screen.queryByText("https://example.org/movie.mp4?quality=hd#clip")).toBeNull()
  fireEvent.click(screen.getByLabelText("Actions for movie.mp4"))
}

it("explains why Compare is disabled with one completed report", () => {
  openRecentMenu(false)
  expect(screen.getByRole("menuitem", { name: /Compare.*Needs two completed reports/ })).toHaveAttribute(
    "aria-disabled",
    "true"
  )
})

it.each(["Copy", "Share"])("offers saved formats including empty text for %s from Recent", (action) => {
  openRecentMenu()
  expect(screen.getByText("Refresh")).toBeInTheDocument()
  expect(screen.getByText("Compare")).toBeInTheDocument()
  expect(screen.getByText("Delete")).toBeInTheDocument()
  fireEvent.click(screen.getByText(action))
  expect(screen.getByLabelText(action + " JSON")).toBeEnabled()
  expect(screen.getByLabelText(action + " Text")).toBeEnabled()
  expect(screen.queryByLabelText(action + " XML")).toBeNull()
})

it("hides Download PNG in an outdated browser", () => {
  const supports = vi.spyOn(CSS, "supports").mockReturnValue(false)
  openRecentMenu()
  expect(screen.getByText("Share")).toBeInTheDocument()
  expect(screen.queryByText("Download PNG")).toBeNull()
  supports.mockRestore()
})

it("opens a branded preview directly from Recent", () => {
  openRecentMenu()
  fireEvent.click(screen.getByText("Download PNG"))
  expect(screen.getByRole("dialog", { name: "Download PNG" })).toBeInTheDocument()
  expect(screen.getByText("MediaPeek")).toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Download" })).toBeEnabled()
  expect(screen.getByAltText("Scan to open the MediaPeek homepage")).toHaveAttribute("src", "/mediapeek-qr.png")
  for (const name of ["4k", "hdr", "dolby-vision", "dolby-atmos", "lossless", "ad"]) {
    expect(screen.getAllByAltText(name.replaceAll("-", " ") + " badge")[0]).toHaveAttribute(
      "src",
      `/badges/${name}.svg`
    )
  }
  fireEvent.click(screen.getByRole("radio", { name: "Dark" }))
  expect(screen.getByAltText("4k badge")).toHaveClass("invert")
})

it("reuses identical shares across remounts and expires them from the original upload", async () => {
  const upload = vi.mocked(uploadToPrivateBin).mockReset()
  const base = "https://privatebin.net/?"
  upload.mockImplementation(async () => ({ url: base + upload.mock.calls.length + "#key" }))
  const saved = await reportStorageStore.save({
    sourceUrl: "https://example.org/file",
    filename: "file",
    analyzedAt: new Date().toISOString(),
    outputs: { json: "{}", text: "" },
  })
  const clock = vi.spyOn(Date, "now")
  const start = Date.now()
  const mount = (json = "{}") =>
    renderHook(() => useMediaActions({ reportId: saved.id, url: saved.sourceUrl, data: { json, text: "" } }))
  try {
    clock.mockReturnValue(start)
    const first = mount()
    const share = () => first.result.current.getShareUrl("json", "JSON")
    const link = base + "1#key"
    expect(await Promise.all([share(), share()])).toEqual([link, link])
    first.unmount()
    await reportStorageStore.list()
    clock.mockReturnValue(start + 7 * 86_400_000 - 1)
    const second = mount()
    expect(await second.result.current.getShareUrl("json", "JSON")).toBe(link)
    expect(upload).toHaveBeenCalledTimes(1)
    expect(await second.result.current.getShareUrl("text", "Text")).toBe(base + "2#key")
    clock.mockReturnValue(start + 7 * 86_400_000)
    expect(await second.result.current.getShareUrl("json", "JSON")).toBe(base + "3#key")
    const changed = mount('{"changed":true}')
    expect(await changed.result.current.getShareUrl("json", "JSON")).toBe(base + "4#key")
    expect(upload).toHaveBeenCalledTimes(4)
  } finally {
    clock.mockRestore()
    await reportStorageStore.delete(saved.id)
  }
})

it("copies the original source URL directly from Recent", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal("navigator", Object.create(navigator, { clipboard: { value: { writeText } } }))
  try {
    openRecentMenu()
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Copy media URL" }))
    })
    expect(writeText).toHaveBeenCalledWith("https://example.org/movie.mp4?quality=hd#clip")
  } finally {
    vi.unstubAllGlobals()
  }
})

it("opens saved metadata as JSON and keeps file-level view changes local", () => {
  localStorage.setItem("mediaView", "json")
  try {
    const file = <MediaView stored url="https://example.org/movie.mp4" data={{ ...report, text: "Track details" }} />
    const { unmount } = render(file)
    expect(screen.getByRole("heading", { name: "JSON" })).toBeVisible()
    expect(screen.getByText(/"CompleteName": "movie.mp4"/)).toBeVisible()
    fireEvent.click(screen.getByLabelText("Options"))
    fireEvent.click(screen.getByText("View as"))
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Text" }))
    expect(screen.getByText("Track details")).toBeVisible()
    fireEvent.click(screen.getByLabelText("Options"))
    fireEvent.click(screen.getByText("View as"))
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Default" }))
    expect(screen.getByText("Container")).toBeVisible()
    unmount()
    render(file)
    expect(screen.getByRole("heading", { name: "JSON" })).toBeVisible()
  } finally {
    localStorage.removeItem("mediaView")
  }
})

it("switches from the structured view to the original JSON without requesting another analysis", () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected network request"))
  try {
    render(<MediaView url="https://example.org/movie.mp4" data={report} />)
    expect(screen.getByText("Container")).toBeVisible()
    fireEvent.click(screen.getByLabelText("Options"))
    fireEvent.click(screen.getByText("View as"))
    fireEvent.click(screen.getByRole("menuitemradio", { name: "JSON" }))
    const output = screen.getByText(/"CompleteName": "movie.mp4"/)
    expect(JSON.parse(output.textContent)).toEqual(JSON.parse(report.json))
    expect(fetchSpy).not.toHaveBeenCalled()
  } finally {
    fetchSpy.mockRestore()
  }
})

it("keeps original report text intact when maximizing and exiting with Escape", () => {
  const text =
    "General\nComplete name                             : movie.mp4\nUnique ID                 : " + "9".repeat(120)
  render(<MediaView stored initialTextView url="https://example.org/movie.mp4" data={{ ...report, text }} />)
  const region = screen.getByRole("region", { name: "Text output" })
  expect(screen.getByRole("heading", { name: "General" })).toBeVisible()
  expect(screen.queryByRole("heading", { name: "Text output" })).toBeNull()
  expect(region.textContent).toBe(text)
  fireEvent.click(screen.getByRole("button", { name: "Maximize" }))
  expect(screen.getByRole("button", { name: "Minimize" })).toBeVisible()
  fireEvent.keyDown(window, { key: "Escape" })
  expect(screen.getByRole("button", { name: "Maximize" })).toBeVisible()
  expect(region.textContent).toBe(text)
})

const savedTextView = (normalText?: string) => (
  <MediaView
    stored
    initialTextView
    url="https://example.org/movie.mp4"
    data={{ ...report, text: "Full tags", normalText }}
  />
)

it("switches saved Text detail without losing empty normal output or older full reports", async () => {
  const response = Promise.withResolvers<Response>()
  const fetchOutput = vi.spyOn(globalThis, "fetch").mockReturnValueOnce(response.promise)
  const { rerender } = render(savedTextView("Normal tags"))
  const region = screen.getByRole("region", { name: "Text output" })
  expect(region.textContent).toBe("Full tags")
  try {
    localStorage.setItem("textDetail", "normal")
    act(() => {
      window.dispatchEvent(new Event("storage"))
    })
    expect(region.textContent).toBe("Normal tags")
    rerender(savedTextView(""))
    expect(screen.getByRole("status")).toHaveTextContent("MediaInfo returned no text for this file")
    rerender(savedTextView())
    expect(region).not.toHaveTextContent("Full tags")
    expect(screen.getByText(/Loading text without full details/)).toBeVisible()
    expect(JSON.parse(String(fetchOutput.mock.calls[0][1]?.body))).toEqual({
      url: "https://example.org/movie.mp4",
      format: ["normalText"],
    })
    await act(async () => {
      response.resolve(Response.json({ success: true, requestId: "new", results: { normalText: "New tags" } }))
    })
    expect(region.textContent).toBe("New tags")
  } finally {
    fetchOutput.mockRestore()
    localStorage.removeItem("textDetail")
  }
})

it("uses normal JSON only in the raw view and keeps full metadata for Default", () => {
  localStorage.setItem("textDetail", "normal")
  localStorage.setItem("mediaView", "json")
  try {
    render(
      <MediaView
        stored
        url="https://example.org/movie.mp4"
        data={{ ...report, normalJson: '{"summary":"Normal JSON"}' }}
      />
    )
    expect(screen.getByText(/"summary": "Normal JSON"/)).toBeVisible()
    fireEvent.click(screen.getByLabelText("Options"))
    fireEvent.click(screen.getByText("View as"))
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Default" }))
    expect(screen.getByText("Container")).toBeVisible()
  } finally {
    localStorage.removeItem("mediaView")
    localStorage.removeItem("textDetail")
  }
})

const detailOutputs = { ...report, text: "Full tags\r\n", normalText: "", normalJson: '{"summary":"short"}' }
const detailCases = [
  ["full", "JSON", JSON.stringify(JSON.parse(report.json), null, 2)],
  ["normal", "JSON", JSON.stringify({ summary: "short" }, null, 2)],
  ["full", "Text", detailOutputs.text],
  ["normal", "Text", ""],
] as const

it.each(detailCases)("copies and shares exactly the %s %s output", async (detail, label, expected) => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal("navigator", Object.create(navigator, { clipboard: { value: { writeText } } }))
  const upload = vi.mocked(uploadToPrivateBin).mockResolvedValueOnce({ url: "https://privatebin.net/?test#key" })
  localStorage.setItem("textDetail", detail)
  try {
    for (const action of ["Copy", "Share"]) {
      const { unmount } = render(<MediaView stored url="https://example.org/movie.mp4" data={detailOutputs} />)
      fireEvent.click(screen.getByLabelText("Options"))
      fireEvent.click(screen.getByText(action))
      await act(async () => {
        fireEvent.click(screen.getByRole("menuitem", { name: action + " " + label }))
      })
      unmount()
    }
    expect(writeText).toHaveBeenCalledWith(expected)
    expect(upload).toHaveBeenLastCalledWith(expected)
  } finally {
    localStorage.removeItem("textDetail")
    vi.unstubAllGlobals()
  }
})

it.each(detailCases)("compares both files using %s %s output", async (detail, label, expected) => {
  const base = {
    id: "base",
    status: "done" as const,
    updatedAt: 0,
    recoveryCount: 0,
    sourceUrl: "https://example.org/base",
    filename: "base",
    analyzedAt: "2026",
    outputs: detailOutputs,
  }
  const target = {
    ...base,
    id: "target",
    filename: "target",
    outputs: { json: '{"full":true}', normalJson: '{"full":false}', text: "full", normalText: "normal" },
  }
  search.format = label.toLowerCase()
  localStorage.setItem("textDetail", detail)
  try {
    const { rerender } = render(
      <ThemeProvider>
        <ReportCompare baseReport={base} reports={[base, target]} onClose={vi.fn()} />
      </ThemeProvider>
    )
    await act(async () => vi.dynamicImportSettled())
    const panels = screen.getAllByRole("tabpanel", { hidden: true })
    expect(panels).toHaveLength(2)
    expect(screen.getByRole("tab", { name: label })).toHaveAttribute("aria-controls", screen.getByRole("tabpanel").id)
    const other = label === "JSON" ? JSON.stringify({ full: detail === "full" }, null, 2) : detail
    expect(screen.getByRole("status", { name: "Compared text" }).textContent).toBe(JSON.stringify([expected, other]))
    if (detail === "normal") {
      rerender(
        <ThemeProvider>
          <ReportCompare
            baseReport={base}
            reports={[base, { ...target, outputs: { json: "{}", text: "full" } }]}
            onClose={vi.fn()}
          />
        </ThemeProvider>
      )
      expect(screen.queryByRole("status", { name: "Compared text" })).toBeNull()
      expect(screen.getByText(`Loading ${label === "JSON" ? "JSON" : "text"} without full details…`)).toBeVisible()
    }
  } finally {
    search.format = "text"
    localStorage.removeItem("textDetail")
  }
})

it("does not offer full-only saved formats for copy or share in normal mode", () => {
  localStorage.setItem("textDetail", "normal")
  try {
    render(<MediaView stored url="https://example.org/movie.mp4" data={{ ...report, text: "Full tags" }} />)
    fireEvent.click(screen.getByLabelText("Options"))
    for (const action of ["Copy", "Share"]) {
      expect(screen.getByRole("menuitem", { name: action })).toHaveAttribute("aria-disabled", "true")
    }
  } finally {
    localStorage.removeItem("textDetail")
  }
})
