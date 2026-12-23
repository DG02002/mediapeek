import { render, fireEvent, screen, act } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MEDIA_EXPORT_SCALE } from "~/constants"

import { exportMediaReportAsPng } from "./media-view/media-export"
import type { MediaPngExportDependencies } from "./media-view/media-export"
import { ThemeProvider, useTheme } from "./theme-provider"

function Toggle() {
  const { theme, setTheme } = useTheme()
  return (
    <button type="button" onClick={() => setTheme("dark")}>
      {theme}
    </button>
  )
}
it("uses memory when storage is restricted and follows later tab changes", () => {
  const spy = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("Restricted", "SecurityError")
  })
  try {
    render(
      <ThemeProvider>
        <Toggle />
      </ThemeProvider>
    )
    fireEvent.click(screen.getByRole("button"))
    expect(document.documentElement.classList.contains("dark")).toBe(true)
  } finally {
    spy.mockRestore()
  }
  localStorage.setItem("theme", "light")
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key: "theme" }))
  })
  expect(document.documentElement.classList.contains("light")).toBe(true)
})

const capturePngMock = vi.fn<MediaPngExportDependencies["capturePng"]>()

describe("exportMediaReportAsPng", () => {
  beforeEach(() => {
    capturePngMock.mockResolvedValue("data:image/png;base64,export")
  })

  afterEach(() => {
    capturePngMock.mockReset()
    vi.restoreAllMocks()
    document.documentElement.className = ""
    document.body.style.transition = ""
  })

  it("does not download an incomplete PNG when a badge fails to load", async () => {
    const element = document.createElement("div")
    const badge = document.createElement("img")
    badge.decode = vi.fn().mockRejectedValue(new Error("missing badge"))
    element.append(badge)
    await expect(
      exportMediaReportAsPng({ element, filename: "movie.mp4", theme: "dark" }, { capturePng: capturePngMock })
    ).rejects.toThrow("An image couldn’t load")
    expect(capturePngMock).not.toHaveBeenCalled()
  })

  it("draws the real page with its styles, fonts and pictures inside the image", async () => {
    const style = document.createElement("style")
    style.textContent = '@font-face { font-family: Sample; src: url("/sample.woff2") } .card > p { color: red }'
    const element = document.createElement("div")
    element.innerHTML = '<p>Sample \u0001name</p><img src="/badges/hd.svg" alt="">'
    document.body.append(style, element)
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("file"))
    let source = ""
    HTMLImageElement.prototype.decode = vi.fn(async function decode(this: HTMLImageElement) {
      if (this.src.startsWith("data:image/svg+xml")) source = decodeURIComponent(this.src)
    })
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null)
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,export")
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    try {
      await exportMediaReportAsPng({ element, filename: "movie.mp4", theme: "dark" })
    } finally {
      Reflect.deleteProperty(HTMLImageElement.prototype, "decode")
      style.remove()
      element.remove()
    }
    const svg = new DOMParser().parseFromString(source.slice(source.indexOf(",") + 1), "image/svg+xml")
    expect(svg.querySelector("parsererror")).toBeNull()
    expect(svg.querySelector("p")?.textContent).toBe("Sample name")
    expect(svg.querySelector("style")?.textContent).toContain(".card > p")
    expect(svg.querySelector("style")?.textContent).toMatch(/url\("data:[^"]*;base64,/)
    expect(svg.querySelector("img")?.getAttribute("src")).toMatch(/^data:[^"]*;base64,/)
  })

  it("exports both themes and restores the page theme after each capture", async () => {
    const element = document.createElement("div")
    document.body.append(element)
    document.documentElement.className = "dark app-theme"
    document.body.style.transition = "background-color 1s"
    const capturedDarkTheme: Array<boolean> = []
    const downloadedFilenames: Array<string> = []
    capturePngMock.mockImplementation(async () => {
      capturedDarkTheme.push(document.documentElement.classList.contains("dark"))

      return "data:image/png;base64,export"
    })

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
      const downloadLink = document.body.querySelector<HTMLAnchorElement>("a[download]")

      if (downloadLink) {
        downloadedFilenames.push(downloadLink.download)
      }
    })

    await exportMediaReportAsPng(
      { element, filename: "sample/report.mkv", theme: "light" },
      { capturePng: capturePngMock }
    )
    await exportMediaReportAsPng(
      { element, filename: "sample/report.mkv", theme: "dark" },
      { capturePng: capturePngMock }
    )

    expect(capturePngMock).toHaveBeenNthCalledWith(1, element, { scale: MEDIA_EXPORT_SCALE })
    expect(capturePngMock).toHaveBeenNthCalledWith(2, element, { scale: MEDIA_EXPORT_SCALE })
    expect(capturedDarkTheme).toEqual([true, true])
    expect(downloadedFilenames).toEqual(["sample-report.mkv-light.png", "sample-report.mkv-dark.png"])
    expect(clickSpy).toHaveBeenCalledTimes(2)
    expect(document.documentElement.className).toBe("dark app-theme")
    expect(document.body.style.transition).toBe("background-color 1s")

    clickSpy.mockRestore()
    element.remove()
  })
})
