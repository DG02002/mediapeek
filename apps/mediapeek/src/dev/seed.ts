import { createElement } from "react"

import { createBrowserAnalysisSession } from "~/modules/analysis/analysis-session"
import type { AnalysisSession, AnalysisResult } from "~/modules/analysis/analysis-session"
import { createAnalysisStore } from "~/modules/analysis/analysis-store"
import type { AnalysisItem } from "~/modules/analysis/analysis-store"
import { reportStorageStore } from "~/modules/reports/report-storage"
import type { StoredReport, StoredReportsSnapshot, StoredReportsStore } from "~/modules/reports/report-storage"

import alternate from "./fixtures/alternate.json"
import archive from "./fixtures/archive.json"
import master from "./fixtures/master.json"
import streaming from "./fixtures/streaming.json"
import studio from "./fixtures/studio.json"
import wide from "./fixtures/wide.json"
import { sampleIds } from "./sample-ids"
import { SeedControls as Controls } from "./seed-controls"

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
const reports = [
  report("master", "Feature.Master.UHD.mkv", master, 1),
  report("alternate", "Feature.Alternate.UHD.mkv", alternate, 2),
  { ...report("archive", "Feature.Surround.mkv", archive, 24), sourceUrl: source("Collection.tar"), warnings },
  report("studio", "Studio.Session.flac", { ...studio, text: "" }, 48),
]
async function populate(reset: boolean) {
  await reportStorageStore.list()
  const { error, reports: current } = reportStorageStore.getSnapshot()
  if (error) throw Error(error)
  const legacy = current.filter((entry) => entry.id.startsWith("seed-"))
  const untimed = current.filter((entry) => !entry.timings && reports.some((sample) => sample.id === entry.id))
  if (!reset && current.length && !legacy.length && !untimed.length) return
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
        for (const entry of untimed) {
          store.put({ ...entry, timings: reports.find((sample) => sample.id === entry.id)?.timings })
        }
        for (const entry of legacy) {
          const id = Object.entries(sampleIds).find(([name]) => "seed-" + name === entry.id)?.[1]
          if (id && !current.some((row) => row.id === id)) {
            store.delete(entry.id)
            store.put({ ...entry, id })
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
        throw Error("The source stopped responding. Try again.")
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
const items: Array<AnalysisItem> = [
  done(
    sampleIds.stream,
    source("Feature.Stream.mp4"),
    scenario === "loading-text" || scenario === "text-error"
      ? { json: streaming.json, xml: streaming.xml, html: streaming.html }
      : streaming
  ),
  done(sampleIds.warnings, source("Collection.tar"), archive, warnings),
  { id: sampleIds.progress, url: active, status: "analyzing" },
  {
    id: sampleIds.upstream,
    url: failed,
    status: "error",
    timings: { connect: 182, read: 324 },
    failedStep: "read",
    message: "502 · The media server disconnected while reading the file. Try again.",
  },
  {
    id: sampleIds.limited,
    url: limited,
    status: "error",
    timings: { connect: 112 },
    failedStep: "connect",
    message: "429 RATE_LIMITED · Too many requests. Retry to verify access.",
  },
  done(sampleIds.corrupt, source("Feature.Incomplete.mkv"), { ...wide, json: wide.json.slice(0, 96) }),
]

export function isPreviewItem(id: string) {
  return items.some((item) => item.id === id)
}

export function createSeedStore(runner: NonNullable<Parameters<typeof createAnalysisStore>[3]>) {
  const browser = createBrowserAnalysisSession()
  let pending: AbortController | undefined
  const listeners = new Set<() => void>()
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
    getSnapshot: () =>
      pending
        ? {
            phase: "analyzing",
            url: active,
            progress: {
              stage: "remote_seek_fetch_started",
              extraRead: true,
              timings: { connect: 182, read: 324, inspect: 642, seek: 226 },
              title: "Reading more data",
              message: "MediaInfo requested another part of the file to check the track details.",
            },
          }
        : browser.getSnapshot(),
    async analyze(url, token, challenge) {
      if (url === active && location.pathname.endsWith(sampleIds.progress)) {
        const controller = new AbortController()
        pending = controller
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
    async (job) => {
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
