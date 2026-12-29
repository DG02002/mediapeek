import "fake-indexeddb/auto"
import { assert as assertProperty, asyncProperty, dictionary, integer, jsonValue, property, string } from "fast-check"
import { it, expect, describe, afterEach, vi } from "vitest"

import { MAX_PRIVATEBIN_RESPONSE_BYTES } from "~/constants"
import { cleanAudioTrackTitle, cleanSubtitleTrackTitle, getFirstDefinedFormat } from "~/lib/formatters"
import { uploadToPrivateBin } from "~/modules/share/privatebin"

import { parseMediaReport } from "../media-report"
import { clearStoredReports, reportStorageStore as store } from "../report-storage"

it("retains every output across reload and publishes writes without loading flashes", async () => {
  await store.list()
  const loading: Array<boolean> = []
  const unsubscribe = store.subscribe(() => loading.push(store.getSnapshot().isLoading))
  try {
    await assertProperty(
      asyncProperty(string(), string(), async (text, json) => {
        const report = await store.save({
          sourceUrl: "https://example.org/movie",
          filename: "movie",
          analyzedAt: new Date().toISOString(),
          outputs: { json, text },
        })
        expect(store.getSnapshot().reports).toEqual([report])
        await store.list()
        expect(store.getSnapshot().reports).toEqual([report])
        await store.delete(report.id)
        expect(store.getSnapshot().reports).toEqual([])
        await store.list()
        expect(store.getSnapshot().reports).toEqual([])
      }),
      { seed: 1019 }
    )
    expect(loading).not.toContain(true)
  } finally {
    unsubscribe()
  }
})

describe("Media report", () => {
  it("interprets file, tracks, archive state, chapters, and accessibility", () => {
    const parsed = parseMediaReport({
      json: JSON.stringify({
        creatingLibrary: { name: "MediaInfoLib", version: "25.04", url: "https://mediaarea.net" },
        media: {
          track: [
            {
              "@type": "General",
              CompleteName: "inner.mkv",
              Format: "Matroska",
              Duration_String: "1 h 2 min",
              FileSize_String: "4.2 GiB",
              Archive_Name: "outer.zip",
              Archive_Sizing_Status: "estimated",
              Archive_Sizing_Source: "unknown",
              Archive_Sizing_Warning: "Archive-derived values may be inaccurate.",
            },
            {
              "@type": "Video",
              "@typeorder": "1",
              Format: "AVC",
              Format_Info: "Advanced Video Codec",
              Width: "1920",
              Height: "1080",
            },
            {
              "@type": "Audio",
              "@typeorder": "2",
              Format: "AAC",
              Language_String: "English",
              Title: "Audio Description",
            },
            { "@type": "Text", "@typeorder": "3", Format: "utf8", Language_String: "English", Title: "English SDH" },
            { "@type": "Menu", extra: { _00_10_00_000: "en:Second chapter", _00_00_00_000: "en:First chapter" } },
          ],
        },
      }),
      sourceUrl: "https://example.com/outer.zip",
    })

    expect(parsed).toEqual({
      ok: true,
      report: expect.objectContaining({
        file: {
          displayName: "inner.mkv",
          duration: "1h 2min",
          size: "4.2 GiB",
          archive: {
            name: "outer.zip",
            sizing: {
              confidence: "estimated",
              source: "unknown",
              warning: "Archive-derived values may be inaccurate.",
            },
          },
        },
        container: { format: expect.objectContaining({ name: "Matroska" }) },
        videos: [
          expect.objectContaining({
            key: "video:1",
            formatName: "AVC",
            formatInfo: "Advanced Video Codec",
            width: "1920",
            height: "1080",
          }),
        ],
        audios: [expect.objectContaining({ key: "audio:2", language: "English", title: "Audio Description" })],
        subtitles: [expect.objectContaining({ key: "subtitle:3", language: "English", title: "English SDH" })],
        chapters: [
          { time: "00:00:00.000", name: "First chapter" },
          { time: "00:10:00.000", name: "Second chapter" },
        ],
        accessibility: { audioDescription: true, closedCaptions: false, sdh: true },
        engine: { name: "MediaInfoLib", version: "25.04", url: "https://mediaarea.net" },
      }),
    })
  })

  it.each([
    { json: "", code: "missing-json" },
    { json: "{not-json", code: "invalid-json" },
    { json: "{}", code: "invalid-document" },
  ])("returns $code instead of throwing", ({ json, code }) => {
    expect(parseMediaReport({ json, sourceUrl: "" })).toMatchObject({ ok: false, error: { code } })
  })
})

describe("first defined track format", () => {
  it("selects the first defined value and preserves empty strings", () => {
    expect(getFirstDefinedFormat(undefined, "AAC", "fallback")).toBe("AAC")
    expect(getFirstDefinedFormat(undefined, "", "fallback")).toBe("")
    expect(getFirstDefinedFormat(undefined)).toBeUndefined()
  })
})

describe("track title cleanup", () => {
  it("removes punctuation-heavy audio codec labels from titles", () => {
    expect(
      cleanAudioTrackTitle(
        "English DD+ E-AC-3 5.1 @ 640 kb/s",
        {
          Format: "E-AC-3",
          Format_Commercial_IfAny: "Dolby Digital Plus",
          BitRate_String: "640 kb/s",
          Channels_String: "6 channels",
        },
        "English"
      )
    ).toBeNull()
  })

  it("cleans preview-style hi-res lossless titles fully", () => {
    expect(
      cleanAudioTrackTitle(
        "Hi-Res Lossless",
        { Format: "FLAC", Compression_Mode: "Lossless", BitDepth: 24, SamplingRate: 96_000 },
        "English"
      )
    ).toBeNull()
  })

  it("removes titles that duplicate the audio language exactly", () => {
    expect(
      cleanAudioTrackTitle(
        "English",
        {
          Format: "E-AC-3",
          Format_String: "E-AC-3 JOC",
          Format_Commercial_IfAny: "Dolby Digital Plus with Dolby Atmos",
          BitRate_String: "768 kb/s",
          Channels_String: "6 channels",
          SamplingRate_String: "48.0 kHz",
        },
        "English"
      )
    ).toBeNull()
  })

  it("keeps meaningful subtitle labels after cleanup", () => {
    expect(cleanSubtitleTrackTitle("English SDH Subtitle", { Format: "utf8" }, "English")).toBe("SDH")
  })
})

describe("uploadToPrivateBin", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("cancels and rejects an oversized response body", async () => {
    const cancel = vi.fn()

    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(MAX_PRIVATEBIN_RESPONSE_BYTES + 1))
      },
      cancel,
    })

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(body, { status: 200 }))

    await expect(uploadToPrivateBin("report data")).rejects.toThrow("PrivateBin response exceeded the maximum size.")
    expect(cancel).toHaveBeenCalledOnce()
  })

  it("passes caller cancellation to the upload request", async () => {
    const controller = new AbortController()
    const cancellation = new DOMException("Upload cancelled.", "AbortError")
    controller.abort(cancellation)

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const signal = init?.signal

      expect(signal?.aborted).toBe(true)
      throw signal?.reason
    })

    await expect(uploadToPrivateBin("report data", controller.signal)).rejects.toThrow("Upload cancelled.")
    expect(fetchMock).toHaveBeenCalledOnce()
  })
})

it("skips corrupt entries while retaining valid reports", async () => {
  await store.list()
  const valid = await store.save({
    filename: "movie",
    sourceUrl: "https://example.com/movie",
    analyzedAt: new Date().toISOString(),
    outputs: { text: "" },
  })
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open("mediapeek")
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const transaction = request.result.transaction("reports", "readwrite")
      transaction.objectStore("reports").put({ ...valid, id: "broken", outputs: { json: 42 } })
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
      request.result.close()
    }
  })
  await store.list()
  expect(store.getSnapshot().reports).toEqual([valid])
  await store.delete(valid.id)
  await store.delete("broken")
})
it("rejects a PrivateBin failure even when an id is present", async () => {
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ status: 1, message: "Upload quota reached", id: "bad", deletetoken: "bad" }))
  try {
    await expect(uploadToPrivateBin("text")).rejects.toThrow("Upload quota reached")
  } finally {
    mock.mockRestore()
  }
})

it("keeps nested values and track extras and cleans titles idempotently", async () => {
  await assertProperty(
    property(string(), dictionary(string(), jsonValue()), integer({ min: 1, max: 6 }), (title, extra, depth) => {
      let format: unknown = "HEVC"
      for (let i = 0; i < depth; i++) format = { "#value": format }
      const json = JSON.stringify({ media: { track: [{ "@type": "Video", Format: format, extra }] } })
      expect(parseMediaReport({ json, sourceUrl: "" })).toMatchObject({
        ok: true,
        report: { videos: [{ formatName: "HEVC" }] },
      })
      for (const clean of [cleanAudioTrackTitle, cleanSubtitleTrackTitle]) {
        const once = clean(title, {}, "English")
        expect(clean(once, {}, "English")).toBe(once)
      }
    }),
    { seed: 24, numRuns: 300 }
  )
})

it("clears all saved reports immediately and after reloading IndexedDB", async () => {
  for (const filename of ["first", "second"]) {
    await store.save({
      sourceUrl: "https://example.org/" + filename,
      filename,
      analyzedAt: new Date().toISOString(),
      outputs: { json: "{}", text: "" },
    })
  }
  expect(store.getSnapshot().reports).toHaveLength(2)
  await clearStoredReports()
  expect(store.getSnapshot().reports).toEqual([])
  await store.list()
  expect(store.getSnapshot()).toEqual({ reports: [], error: null, isLoading: false })
})
