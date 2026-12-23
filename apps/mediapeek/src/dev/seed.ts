import { createElement } from "react"

import { createBrowserAnalysisSession } from "~/modules/analysis/analysis-session"
import type { AnalysisSession, AnalysisResult, AnalysisProgress } from "~/modules/analysis/analysis-session"
import { createAnalysisStore } from "~/modules/analysis/analysis-store"
import type { AnalysisItem } from "~/modules/analysis/analysis-store"
import { reportStorageStore } from "~/modules/reports/report-storage"
import type { StoredReport, StoredReportsSnapshot, StoredReportsStore } from "~/modules/reports/report-storage"

import alternateFixture from "./fixtures/alternate.json"
import archiveFixture from "./fixtures/archive.json"
import masterFixture from "./fixtures/master.json"
import streamingFixture from "./fixtures/streaming.json"
import studioFixture from "./fixtures/studio.json"
import wideFixture from "./fixtures/wide.json"
import { sampleIds } from "./sample-ids"
import { SeedControls as Controls } from "./seed-controls"

function sampleOutputs(fixture: { json: string; text: string }) {
  const data: unknown = JSON.parse(fixture.json)
  const normalJson = JSON.stringify(
    data,
    (key, value: unknown) => (/_String\d*$|^(Count|StreamCount|StreamKind.*|Inform)$/.test(key) ? undefined : value),
    2
  )
  const fields = new Map<string, string>()
  const normalText = fixture.text
    .split(/\n\n+/)
    .map((section) => {
      fields.clear()
      for (const line of section.split("\n")) {
        const [label, value] = line.split(" : ")
        const previous = fields.get(label)
        if (!previous || (previous.match(/ : \d+$/) && value && /\d [a-z]/i.test(value))) fields.set(label, line)
      }
      return [...fields.values()].join("\n")
    })
    .join("\n\n")
  return { ...fixture, normalJson, normalText }
}
const master = sampleOutputs(masterFixture)
const alternate = sampleOutputs(alternateFixture)
const archive = sampleOutputs(archiveFixture)
const studio = sampleOutputs(studioFixture)
const wide = sampleOutputs(wideFixture)
const streaming = sampleOutputs(streamingFixture)

const source = (name: string) => "https://media.example/" + name
const warnings = ["source_range_unsupported", "archive_entry_truncated"] as const
function report(
  id: keyof typeof sampleIds,
  filename: string,
  outputs: StoredReport["outputs"],
  hours: number
): StoredReport {
  return {
    id: sampleIds[id],
    status: "done",
    timings: { connect: 182, read: 324, inspect: 642, report: 84 },
    updatedAt: Date.now() - hours * 3_600_000,
    recoveryCount: 0,
    filename,
    sourceUrl: source(filename),
    outputs,
    analyzedAt: new Date(Date.now() - hours * 3_600_000).toISOString(),
  }
}
const longReports = [
  headerPreview(
    "longName",
    "Northern Lights - Season 02 Episode 08 - Beyond the Arctic Circle (Extended Edition) [2160p HDR].mkv"
  ),
  headerPreview("unbroken", `CameraB20261222T235959Z${"0123456789abcdef".repeat(6)}.mkv`),
  headerPreview("manyBadges", "星空の旅 – Voyage au-delà des étoiles – IMAX.2160p.Dolby.Vision.HDR10+.Atmos.DTS-X.mkv"),
]
const reports = [
  report("master", "Feature.Master.UHD.mkv", master, 1),
  report("alternate", "Feature.Alternate.UHD.mkv", alternate, 2),
  { ...report("archive", "Feature.Surround.mkv", archive, 24), sourceUrl: source("Collection.tar"), warnings },
  report("studio", "Studio.Session.flac", { ...studio, text: "", normalText: "" }, 48),
]
function upgrade(entry: StoredReport) {
  const sample = reports.find((row) => row.id === entry.id)
  if (!sample) return entry
  const outputs = { ...entry.outputs }
  if (outputs.json === sample.outputs.json) outputs.normalJson ??= sample.outputs.normalJson
  if (outputs.text === sample.outputs.text) outputs.normalText ??= sample.outputs.normalText
  if (
    entry.timings &&
    outputs.normalJson === entry.outputs.normalJson &&
    outputs.normalText === entry.outputs.normalText
  ) {
    return entry
  }
  return { ...entry, outputs, timings: entry.timings ?? sample.timings }
}

async function populate(reset: boolean) {
  await reportStorageStore.list()
  const { error, reports: current } = reportStorageStore.getSnapshot()
  if (error) throw Error(error)
  const legacy = current.filter((entry) => entry.id.startsWith("seed-"))
  const updates = current.map(upgrade).filter((entry, index) => entry !== current[index])
  if (!reset && current.length && !legacy.length && !updates.length) return
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open("mediapeek-dev-seed")
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction("reports", "readwrite")
      const store = tx.objectStore("reports")
      if (reset) store.clear()
      if (reset || !current.length) {
        for (const entry of reports) store.put(entry)
      } else {
        for (const entry of updates) store.put(entry)
        for (const entry of legacy) {
          const id = Object.entries(sampleIds).find(([name]) => "seed-" + name === entry.id)?.[1]
          if (id && !current.some((row) => row.id === id)) {
            store.delete(entry.id)
            store.put(upgrade({ ...entry, id }))
          }
        }
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })
  await reportStorageStore.list()
}
await populate(false)

const scenario = new URLSearchParams(location.search).get("demo") ?? ""
export function textPreview(id: string) {
  if (id === sampleIds.studio && scenario === "empty-text") return "saved"
  if (id === sampleIds.stream && (scenario === "loading-text" || scenario === "text-error")) return "live"
  return undefined
}
export function SeedControls() {
  return createElement(Controls, {
    reset: () => {
      void populate(true).then(() => location.assign("/app"))
    },
  })
}
const tracks = (codec: string) => Array.from({ length: 5000 }, (_, i) => `Track ${i}: ${codec}`).join("\n")
function preview(): StoredReportsSnapshot | undefined {
  const snapshot = { reports: [], error: null, isLoading: false }
  const [base, alternateReport] = reports
  switch (scenario) {
    case "long-names":
      return { ...snapshot, reports: longReports }
    case "empty-text":
      return { ...snapshot, reports: [reports[3]] }
    case "empty":
      return snapshot
    case "storage":
      return { ...snapshot, error: "Storage is temporarily blocked. Close other MediaPeek tabs and retry." }
    case "one":
      return { ...snapshot, reports: [base] }
    case "missing":
      return { ...snapshot, reports: [{ ...base, outputs: { json: master.json } }, alternateReport] }
    case "large-diff": {
      return {
        ...snapshot,
        reports: [
          { ...base, outputs: { text: tracks("AVC") } },
          { ...alternateReport, outputs: { text: tracks("HEVC") } },
        ],
      }
    }
    case "identical":
      return {
        ...snapshot,
        reports: [base, { ...alternateReport, filename: "Feature.Master.Copy.mkv", outputs: base.outputs }],
      }
    default:
      return undefined
  }
}
let simulated = preview()
export const previewStore: StoredReportsStore = {
  ...reportStorageStore,
  getSnapshot: () => simulated ?? reportStorageStore.getSnapshot(),
  async list() {
    if (!simulated) await reportStorageStore.list()
  },
}
export function retryStorage() {
  simulated = undefined
  return reportStorageStore.list()
}
export function createItemSession(initialAnalysis: AnalysisResult) {
  const session = createBrowserAnalysisSession({ initialAnalysis })
  if (
    initialAnalysis.url !== source("Feature.Stream.mp4") ||
    (scenario !== "loading-text" && scenario !== "text-error")
  ) {
    return session
  }
  let firstRead = true
  const failure = Promise.withResolvers<string>()
  return {
    ...session,
    output: async (format: Parameters<AnalysisSession["output"]>[0]) => {
      if (format !== "text") return session.output(format)
      if (scenario === "loading-text") return failure.promise
      if (firstRead) {
        await Promise.resolve()
        firstRead = false
        throw Error(
          "The file’s server took too long to answer. It may be offline or very slow. Try again later, or use a different link."
        )
      }
      return streaming.text
    },
  }
}

const active = source("Feature.Wide.mp4")
const failed = source("Feature.Backup.mkv")
const limited = source("Feature.Protected.mp4")
function done(
  id: string,
  url: string,
  outputs: AnalysisResult["outputs"],
  issues?: AnalysisResult["warnings"]
): AnalysisItem {
  return {
    id,
    url,
    status: "done",
    analysis: {
      url,
      outputs,
      warnings: issues,
      timings: { connect: 182, read: 324, inspect: 642, seek: 226, report: 84 },
    },
  }
}
function headerPreview(id: keyof typeof sampleIds, filename: string) {
  const crowded = id === "manyBadges"
  const track = [
    {
      "@type": "General",
      CompleteName: filename,
      Format: "Matroska",
      Duration_String: "2 h 48 min",
      FileSize_String: "92.4 GiB",
    },
    {
      "@type": "Video",
      Format: "HEVC",
      Width: "3840",
      Height: "2160",
      HDR_Format: crowded ? "Dolby Vision / HDR10+" : "HDR10",
    },
    {
      "@type": "Audio",
      Format: "E-AC-3",
      Language: "en",
      Format_Commercial_IfAny: "Dolby Digital Plus with Dolby Atmos",
    },
    ...(crowded
      ? [
          {
            "@type": "Audio",
            Format: "DTS",
            Format_AdditionalFeatures: "XLL X",
            SamplingRate: "96000",
            BitDepth: "24",
            Compression_Mode: "Lossless",
          },
          { "@type": "Audio", Format: "AC-3", Title: "Audio description" },
          { "@type": "Text", Format: "SubRip", Title: "English SDH" },
          { "@type": "Text", Format: "SubRip", Title: "French CC" },
        ]
      : []),
  ]
  const text = track
    .map(({ "@type": type, ...fields }) =>
      [type, ...Object.entries(fields).map(([key, value]) => key.padEnd(40) + " : " + value)].join("\n")
    )
    .join("\n\n")
  return {
    ...report(id, filename, { json: JSON.stringify({ media: { track } }, null, 2), text }, 1),
    sourceUrl: source(encodeURIComponent(filename)),
  }
}

const items: Array<AnalysisItem> = [
  done(
    sampleIds.stream,
    source("Feature.Stream.mp4"),
    scenario === "loading-text" || scenario === "text-error" ? { json: streaming.json } : streaming
  ),
  ...longReports.map(({ id, sourceUrl, outputs }) => done(id, sourceUrl, outputs)),
  done(sampleIds.warnings, source("Collection.tar"), archive, warnings),
  { id: sampleIds.progress, url: active, status: "analyzing" },
  {
    id: sampleIds.upstream,
    url: failed,
    status: "error",
    timings: { connect: 182, read: 324 },
    failedStep: "read",
    message:
      "The file’s server stopped sending the file before MediaPeek could read it. Try again, or use a different link.",
  },
  {
    id: sampleIds.limited,
    url: limited,
    status: "error",
    timings: { connect: 112 },
    failedStep: "connect",
    message: "You’ve sent too many requests to MediaPeek. Wait one minute, then try again.",
  },
  done(sampleIds.corrupt, source("Feature.Incomplete.mkv"), { ...wide, json: wide.json.slice(0, 96) }),
]

export function isPreviewItem(id: string) {
  return items.some((item) => item.id === id)
}

export function createSeedStore(runner: NonNullable<Parameters<typeof createAnalysisStore>[3]>) {
  const browser = createBrowserAnalysisSession()
  const animated = scenario === "motion" || scenario === "motion-retry"
  let failure: Extract<ReturnType<AnalysisSession["getSnapshot"]>, { phase: "failed" }> | undefined
  let pending: AbortController | undefined
  const listeners = new Set<() => void>()
  let progress: AnalysisProgress = {
    stage: "remote_seek_fetch_started",
    extraRead: true,
    timings: { connect: 182, read: 324, inspect: 642, seek: 226 },
    title: "Reading more data",
    message: "MediaInfo requested another part of the file to check the track details.",
  }
  const session: AnalysisSession = {
    ...browser,
    subscribe(listener) {
      listeners.add(listener)
      const unsubscribe = browser.subscribe(listener)
      return () => {
        listeners.delete(listener)
        unsubscribe()
      }
    },
    getSnapshot: () => (pending ? { phase: "analyzing", url: active, progress } : (failure ?? browser.getSnapshot())),
    async analyze(url, token, challenge) {
      if (url === active && location.pathname.endsWith(sampleIds.progress)) {
        const controller = new AbortController()
        pending = controller
        if (animated) {
          const timings = { connect: 900, read: 1400, inspect: 2200, seek: 1100, report: 600 }
          const stages = [
            ["connect", "initial_fetch_started"],
            ["read", "initial_segment_reading"],
            ["inspect", "analysis_started"],
            ["seek", "remote_seek_fetch_started"],
            ["report", "analysis_completed"],
          ] as const
          const elapsed: Partial<typeof timings> = {}
          try {
            for (const [step, stage] of stages) {
              controller.signal.throwIfAborted()
              progress = {
                stage,
                timings: { ...elapsed },
                observedAt: Date.now(),
                extraRead: step === "seek" || step === "report",
                title: "Analyzing",
                message: "Analyzing media",
              }
              for (const notify of listeners) notify()
              await new Promise<void>((resolve, reject) => {
                const timer = window.setTimeout(resolve, timings[step])
                controller.signal.addEventListener(
                  "abort",
                  () => {
                    window.clearTimeout(timer)
                    reject(controller.signal.reason)
                  },
                  { once: true }
                )
              })
              controller.signal.throwIfAborted()
              elapsed[step] = timings[step]
              if (scenario === "motion-retry" && step === "inspect" && !failure) {
                const message = "The source disconnected while analyzing tracks. Retry to finish the preview."
                failure = { phase: "failed", url, timings: elapsed, failedStep: step, message }
                throw new Error(message)
              }
            }
            failure = undefined
            return { url, outputs: wide, timings }
          } finally {
            if (pending === controller) pending = undefined
          }
        }
        for (const notify of listeners) notify()
        return new Promise<AnalysisResult>((_, reject) => {
          controller.signal.addEventListener("abort", () => reject(controller.signal.reason), { once: true })
        })
      }
      if (url === limited && location.pathname.endsWith(sampleIds.limited)) {
        const controller = new AbortController()
        pending = controller
        try {
          if (!(await challenge?.("seed-challenge", controller.signal))) {
            throw Error("403 AUTH_REQUIRED · Verification is required. Retry to continue.")
          }
          return { url, outputs: streaming }
        } finally {
          pending = undefined
        }
      }
      if (url === failed && location.pathname.endsWith(sampleIds.upstream)) return { url, outputs: alternate }
      return browser.analyze(url, token, challenge)
    },
    cancel() {
      pending?.abort()
      pending = undefined
      browser.cancel()
    },
  }
  return createAnalysisStore(
    session,
    undefined,
    items.filter(
      (item) =>
        location.pathname === "/app/item/" + item.id &&
        !reportStorageStore.getSnapshot().reports.some((report) => report.id === item.id)
    ),
    animated && location.pathname.endsWith(sampleIds.progress)
      ? undefined
      : async (job) => {
          if (job.id === sampleIds.progress) {
            await job.analyze()
            return
          }
          await runner({
            ...job,
            mode:
              isPreviewItem(job.id) && !reportStorageStore.getSnapshot().reports.some((report) => report.id === job.id)
                ? "new"
                : job.mode,
          })
        }
  )
}
