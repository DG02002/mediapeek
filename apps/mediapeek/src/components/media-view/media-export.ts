import { MEDIA_EXPORT_SCALE } from "~/constants"

export type MediaPngExportTheme = "light" | "dark"
interface MediaPngExportRequest {
  element: HTMLElement
  filename: string
  theme: MediaPngExportTheme
  scale?: 2 | 4
}

interface MediaPngCaptureOptions {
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

const SVG_NAMESPACE = "http://www.w3.org/2000/svg"
const LOAD_ERROR = "An image couldn’t load. Check your connection and try again."

const load = async (url: string) => {
  const response = await fetch(url).catch(() => undefined)
  if (!response?.ok) throw new Error(LOAD_ERROR)
  return response
}

const loadAsDataUrl = async (url: string) => {
  const blob = await (await load(url)).blob()
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener("load", () => resolve(String(reader.result)))
    reader.addEventListener("error", () => reject(new Error(LOAD_ERROR)))
    reader.readAsDataURL(blob)
  })
}

const readStyleSheet = async ({ href, ownerNode }: CSSStyleSheet) => {
  if (href && new URL(href).origin !== location.origin) return ""
  const css = href ? await (await load(href)).text() : (ownerNode?.textContent ?? "")
  const fonts = new Set(Array.from(css.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g), ([, url]) => url))
  const sources = await Promise.all(
    Array.from(fonts, async (url) => [url, await loadAsDataUrl(new URL(url, href ?? document.baseURI).href)] as const)
  )
  return sources.reduce((result, [url, dataUrl]) => result.replaceAll(url, dataUrl), css)
}

// The browser lays out the same HTML and CSS again inside an SVG image. Copying measured sizes instead
// makes text wrap when the image rounds a border or a width differently from the screen.
const renderSvg = async (element: HTMLElement) => {
  const { offsetWidth: width, offsetHeight: height } = element
  const { fontFamily, fontSize, lineHeight } = getComputedStyle(element)
  const body = document.createElement("div")
  Object.assign(body.style, { fontFamily, fontSize, lineHeight, display: "grid", gridTemplateRows: `${height}px` })
  body.className = "antialiased"
  body.append(element.cloneNode(true))
  const [styles] = await Promise.all([
    Promise.all(Array.from(document.styleSheets, readStyleSheet)),
    ...Array.from(body.querySelectorAll("img"), async (image) => {
      image.src = await loadAsDataUrl(image.src)
    }),
  ])
  const svg = document.createElementNS(SVG_NAMESPACE, "svg")
  svg.setAttribute("width", String(width))
  svg.setAttribute("height", String(height))
  svg.style.fontSize = getComputedStyle(document.documentElement).fontSize
  const style = document.createElementNS(SVG_NAMESPACE, "style")
  style.textContent = styles.join("\n")
  const page = document.createElementNS(SVG_NAMESPACE, "foreignObject")
  page.setAttribute("width", String(width))
  page.setAttribute("height", String(height))
  page.append(body)
  svg.append(style, page)
  // eslint-disable-next-line no-control-regex
  return new XMLSerializer().serializeToString(svg).replaceAll(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
}

const capturePngFromPage = async (element: HTMLElement, { scale }: MediaPngCaptureOptions): Promise<string> => {
  const image = new Image()
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(await renderSvg(element))
  await image.decode()
  const canvas = document.createElement("canvas")
  canvas.width = element.offsetWidth * scale
  canvas.height = element.offsetHeight * scale
  const context = canvas.getContext("2d")
  // Safari draws the first time before the pictures inside the SVG are ready, and reports nothing.
  for (let draw = 0; draw < 5; draw++) {
    if (draw > 0) {
      await new Promise((resolve) => {
        setTimeout(resolve, 100)
      })
    }
    context?.clearRect(0, 0, canvas.width, canvas.height)
    context?.drawImage(image, 0, 0, canvas.width, canvas.height)
  }
  return canvas.toDataURL("image/png")
}

const defaultMediaPngExportDependencies: MediaPngExportDependencies = { capturePng: capturePngFromPage }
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
        throw new Error(LOAD_ERROR)
      }
    })
  )
  const dataUrl = await dependencies.capturePng(element, { scale })
  if (dataUrl === "data:,") throw new Error("This image is too large for the browser to create. Try a smaller size.")
  downloadDataUrl(dataUrl, getDownloadFilename(filename, theme))
}
