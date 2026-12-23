import workerUrl from "modern-screenshot/worker?url&no-inline"

import {
  MEDIA_EXPORT_DARK_BACKGROUND_COLOR,
  MEDIA_EXPORT_LIGHT_BACKGROUND_COLOR,
  MEDIA_EXPORT_SCALE,
} from "~/constants"

export type MediaPngExportTheme = "light" | "dark"
interface MediaPngExportRequest {
  element: HTMLElement
  filename: string
  theme: MediaPngExportTheme
  scale?: 2 | 4
}

interface MediaPngCaptureOptions {
  backgroundColor: string
  scale: number
}

export interface MediaPngExportDependencies {
  capturePng: (element: HTMLElement, options: MediaPngCaptureOptions) => Promise<string>
}

const getDownloadFilename = (filename: string, theme: MediaPngExportRequest["theme"]) => {
  const safeFilename = filename
    .replaceAll(/[<>:"/\\|?*]/g, "-")
    .replaceAll(/\s+/g, " ")
    .trim()
    .replace(/\.+$/, "")
  return `${safeFilename || "metadata"}-${theme}.png`
}

const capturePngWithModernScreenshot = async (
  element: HTMLElement,
  options: MediaPngCaptureOptions
): Promise<string> => {
  const { domToPng } = await import("modern-screenshot")
  return domToPng(element, {
    ...options,
    width: element.offsetWidth,
    height: element.offsetHeight,
    workerUrl,
    workerNumber: 1,
  })
}

const defaultMediaPngExportDependencies: MediaPngExportDependencies = { capturePng: capturePngWithModernScreenshot }
const downloadDataUrl = (dataUrl: string, filename: string) => {
  const link = document.createElement("a")
  link.href = dataUrl
  link.download = filename
  link.style.display = "none"
  document.body.append(link)
  link.click()
  link.remove()
}

export const exportMediaReportAsPng = async (
  { element, filename, theme, scale = MEDIA_EXPORT_SCALE }: MediaPngExportRequest,
  dependencies: MediaPngExportDependencies = defaultMediaPngExportDependencies
): Promise<void> => {
  if ("fonts" in document) {
    await document.fonts.ready
  }
  await Promise.all(
    Array.from(element.querySelectorAll("img"), async (image) => {
      try {
        await image.decode()
      } catch {
        throw new Error("An image couldn’t load. Check your connection and try again.")
      }
    })
  )
  const dataUrl = await dependencies.capturePng(element, {
    backgroundColor: theme === "dark" ? MEDIA_EXPORT_DARK_BACKGROUND_COLOR : MEDIA_EXPORT_LIGHT_BACKGROUND_COLOR,
    scale,
  })
  if (dataUrl === "data:,") throw new Error("This image is too large for the browser to create. Try a smaller size.")
  downloadDataUrl(dataUrl, getDownloadFilename(filename, theme))
}
