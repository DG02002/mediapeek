import { openAsBlob, readFileSync, writeFileSync } from "node:fs"

import { validateUrl } from "../apps/mediapeek-analyzer/src/fetch/server-utils.ts"
import { mediaInfoFactory } from "../apps/mediapeek-analyzer/src/mediainfo/lib/mediainfo-bundle.js"
const wasm = new WebAssembly.Module(
  readFileSync(new URL("../apps/mediapeek-analyzer/src/mediainfo/lib/MediaInfoModule.wasm", import.meta.url))
)
async function capture(url: string) {
  const signal = AbortSignal.timeout(480_000)
  const local = url.startsWith("file:") ? await openAsBlob(new URL(url)) : undefined
  let total = 0
  let source = url
  let size = 0
  async function chunk(length: number, start: number) {
    total += length
    if (local) {
      size = local.size
      return local.slice(start, start + length).bytes()
    }
    async function request(redirects: number): Promise<Response> {
      validateUrl(source)
      const response = await fetch(source, {
        redirect: "manual",
        headers: { Range: `bytes=${start}-${start + length - 1}`, "accept-encoding": "identity" },
        signal,
      })
      const location = response.headers.get("location")
      if (!location || ![301, 302, 303, 307, 308].includes(response.status)) return response
      await response.body?.cancel()
      if (redirects >= 5) throw Error("Too many redirects")
      source = new URL(location, source).href
      return request(redirects + 1)
    }
    const response = await request(0)
    const range = response.headers.get("content-range")?.match(/^bytes (\d+)-(\d+)\/(\d+)$/)
    if (response.status !== 206 || !range || Number(range[1]) !== start || Number(range[2]) >= start + length) {
      await response.body?.cancel()
      throw Error("Invalid byte range " + response.status)
    }
    source = response.url
    const lengthOnServer = Number(range[3])
    if (
      !Number.isSafeInteger(lengthOnServer) ||
      lengthOnServer <= Number(range[2]) ||
      (size && size !== lengthOnServer)
    ) {
      await response.body?.cancel()
      throw Error("Invalid or changed source size")
    }
    size = lengthOnServer
    const bytes = new Uint8Array(Number(range[2]) - start + 1)
    let offset = 0
    if (!response.body) throw Error("Missing media stream")
    for await (const part of response.body) {
      bytes.set(part, offset)
      offset += part.length
    }
    if (offset !== bytes.length) throw Error("Incomplete range")
    return bytes
  }
  const first = await chunk(1_048_576, 0)
  const parser = await mediaInfoFactory({
    format: "object",
    instantiateWasm(imports, receive) {
      receive(new WebAssembly.Instance(wasm, imports))
    },
  })
  try {
    parser.options.chunkSize = first.length
    const cache = new Map([["0/" + first.length, first]])
    async function read(n: number, start: number) {
      const key = start + "/" + n
      let value = cache.get(key)
      if (!value && total + n > 16 * 1024 * 1024) return new Uint8Array()
      if (!value) {
        value = await chunk(n, start)
        cache.set(key, value)
      }
      return value
    }
    async function output(format: "object" | "Text" | "XML" | "HTML") {
      parser.options.format = format
      parser.options.full = format === "Text" || format === "object"
      const result: unknown = await parser.analyzeData(() => size, read)
      return format === "object" ? JSON.stringify(result, null, 2) : parser.inform()
    }
    return {
      json: await output("object"),
      text: await output("Text"),
      xml: await output("XML"),
      html: await output("HTML"),
    }
  } finally {
    parser.close()
  }
}

const samples = [
  ["master", "Feature.Master.UHD.mkv"],
  ["alternate", "Feature.Alternate.UHD.mkv"],
  ["surround", "Feature.HDR10Plus.mkv"],
  ["archive", "Feature.Surround.mkv"],
  ["streaming", "Feature.Stream.mp4"],
  ["wide", "Feature.Wide.mp4"],
  ["studio", "Studio.Session.flac"],
] as const

interface MediaFields {
  media?: unknown
  track?: unknown
  "@ref"?: unknown
  "@type"?: unknown
  Title?: unknown
  Movie?: unknown
  Language_String?: unknown
  StreamKindPos?: unknown
  CompleteName?: unknown
  extra?: unknown
}
function record(value: unknown): value is MediaFields {
  return !!value && typeof value === "object" && !Array.isArray(value)
}
function sanitize(raw: Awaited<ReturnType<typeof capture>>, name: string, filename: string) {
  const data: unknown = JSON.parse(raw.json)
  if (!record(data) || !record(data.media) || !Array.isArray(data.media.track)) throw Error("Invalid report")
  const tracks: Array<unknown> = data.media.track
  if (!tracks.every(record) || !tracks.some((track) => track["@type"] === "Video" || track["@type"] === "Audio")) {
    throw Error("Missing media tracks")
  }
  delete data.media["@ref"]
  const title = filename.split(".").slice(0, -1).join(" ")
  const original = [tracks[0].Title, tracks[0].Movie].filter(
    (value): value is string => typeof value === "string" && value.length > 0
  )
  const titles: Array<string> = []
  const chapters: Array<string> = []
  for (const track of tracks) {
    const kind = String(track["@type"])
    if (track.Title) {
      const label =
        kind === "Text"
          ? "Subtitles"
          : kind === "Audio" && /commentary/i.test(String(track.Title))
            ? "Commentary"
            : kind
      const language = String(track.Language_String ?? "").replaceAll(/[^a-zA-Z -]/g, "")
      track.Title = kind === "General" ? title : [language, label, track.StreamKindPos].filter(Boolean).join(" ")
      titles.push(String(track.Title))
    }
    if (track.Movie) track.Movie = title
    if (kind === "Menu" && record(track.extra)) {
      for (const key of Object.keys(track.extra)) {
        if (!key.startsWith("_")) continue
        const chapter = "Chapter " + String(chapters.length + 1).padStart(2, "0")
        Object.assign(track.extra, { [key]: chapter })
        chapters.push(chapter)
      }
    }
  }
  function labels() {
    let chapter = 0
    let track = 0
    return (label: string) => {
      if (label.startsWith("_") || /^\d+:/.test(label)) return chapters[chapter++]
      return label === "Title" ? titles[track++] : title
    }
  }
  const textLabel = labels()
  const xmlLabel = labels()
  const htmlLabel = labels()
  tracks[0].CompleteName = filename
  if (name === "archive") {
    Object.assign(tracks[0], {
      Archive_Name: "Collection.tar",
      Archive_Sizing_Status: "estimated",
      Archive_Sizing_Source: "tar-header",
      Archive_Sizing_Warning: "Only part of the archive entry was available.",
    })
  }
  const text = raw.text
    .replaceAll(
      /^(Title|Movie name|\d+:\d+:\d+\.\d+)( +: ).*$/gm,
      (_, label: string, pad: string) => label + pad + textLabel(label)
    )
    .replace(/^General\n/, "General\n" + "Complete name".padEnd(41) + " : " + filename + "\n")
  const xml = raw.xml.replaceAll(
    /<(Title|Movie|_\d+_\d+_\d+_\d+)>[\s\S]*?<\/\1>/g,
    (_, key: string) => "<" + key + ">" + xmlLabel(key) + "</" + key + ">"
  )
  const html = raw.html.replaceAll(
    /(<td class="Prefix">(Title|Movie name|\d+:\d+:\d+\.\d+) :<\/td>\s*<td>)[\s\S]*?<\/td>/g,
    (_, prefix: string, label: string) => prefix + htmlLabel(label) + "</td>"
  )
  if (!text.startsWith("General") || !xml.startsWith("<?xml") || !html.startsWith("<!DOCTYPE html>")) {
    throw Error("Unexpected output format")
  }
  const result = { json: JSON.stringify(data, null, 2), text, xml, html }
  if (original.some((value: string) => Object.values(result).some((output) => output.includes(value)))) {
    throw Error("Source title still present")
  }
  return result
}
const urls = process.argv.slice(2)
if (!urls.length || urls.length > samples.length) throw Error("Provide up to seven sample URLs in README order")
for (const [index, url] of urls.entries()) {
  const sample = samples[index]
  const [name, filename] = sample
  const result = sanitize(await capture(url), name, filename)
  writeFileSync(
    new URL("../apps/mediapeek/src/dev/fixtures/" + name + ".json", import.meta.url),
    JSON.stringify(result, null, 2) + "\n"
  )
}
