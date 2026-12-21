import { createElement } from "react"

import { createAnalysisQueue } from "~/modules/analysis/analysis-queue"
import type { AnalysisQueueItem } from "~/modules/analysis/analysis-queue"
import { createBrowserAnalysisSession } from "~/modules/analysis/analysis-session"
import type { AnalysisSession, AnalysisResult } from "~/modules/analysis/analysis-session"
import { reportStorageStore } from "~/modules/reports/report-storage"
import type { StoredReport, StoredReportsSnapshot, StoredReportsStore } from "~/modules/reports/report-storage"

import alternate from "./fixtures/alternate.json"
import archive from "./fixtures/archive.json"
import master from "./fixtures/master.json"
import streaming from "./fixtures/streaming.json"
import studio from "./fixtures/studio.json"
import surround from "./fixtures/surround.json"
import wide from "./fixtures/wide.json"
import { SeedControls as Controls } from "./seed-controls"

const source = (name: string) => "https://media.example/" + name
const warnings = ["source_range_unsupported", "archive_entry_truncated"] as const
function report(id: string, filename: string, outputs: StoredReport["outputs"], hours: number): StoredReport {
  return {
    id: "seed-" + id,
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
  if (!reset && current.length) return
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open("mediapeek-dev-seed")
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction("reports", "readwrite")
      const store = tx.objectStore("reports")
      if (reset) store.clear()
      for (const entry of reports) store.put(entry)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })
  await reportStorageStore.list()
}
await populate(false)

const scenario = new URLSearchParams(location.search).get("demo") ?? ""
export function SeedControls() {
  if (scenario === "page-error") throw Error("Simulated route failure")
  return createElement(Controls, {
    reset: () => {
      void populate(true).then(() => location.assign("/app"))
    },
  })
}
function preview(): StoredReportsSnapshot | undefined {
  const snapshot = { reports: [], error: null, isLoading: false }
  const [base, alternateReport] = reports
  switch (scenario) {
    case "loading":
      return { ...snapshot, isLoading: true }
    case "empty":
      return snapshot
    case "storage":
      return { ...snapshot, error: "Storage is temporarily blocked. Close other MediaPeek tabs and retry." }
    case "one":
      return { ...snapshot, reports: [base] }
    case "missing":
      return { ...snapshot, reports: [{ ...base, outputs: { json: master.json } }, alternateReport] }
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
const waiting = source("Feature.HDR10Plus.mkv")
const failed = source("Feature.Backup.mkv")
const limited = source("Feature.Protected.mp4")
function done(
  id: string,
  url: string,
  outputs: AnalysisResult["outputs"],
  issues?: AnalysisResult["warnings"]
): AnalysisQueueItem {
  return { id, url, status: "done", analysis: { url, outputs, warnings: issues } }
}
const items: Array<AnalysisQueueItem> = [
  done(
    "stream",
    source("Feature.Stream.mp4"),
    scenario === "loading-text" || scenario === "text-error"
      ? { json: streaming.json, xml: streaming.xml, html: streaming.html }
      : streaming
  ),
  done("warnings", source("Collection.tar"), archive, warnings),
  { id: "progress", url: active, status: "queued" },
  { id: "waiting", url: waiting, status: "queued" },
  {
    id: "upstream",
    url: failed,
    status: "error",
    message: "502 · The media server disconnected while reading the file. Try again.",
  },
  {
    id: "limited",
    url: limited,
    status: "error",
    message: "429 RATE_LIMITED · Too many requests. Retry to verify access.",
  },
  done("corrupt", source("Feature.Incomplete.mkv"), { ...wide, json: wide.json.slice(0, 96) }),
]

export function createSeedQueue() {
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
            progress: { title: "Analyzing metadata", message: "Reading video, audio and subtitle tracks." },
          }
        : browser.getSnapshot(),
    async analyze(url, token, challenge) {
      if (url === active) {
        const controller = new AbortController()
        pending = controller
        for (const notify of listeners) notify()
        return new Promise<AnalysisResult>((_, reject) => {
          controller.signal.addEventListener("abort", () => reject(controller.signal.reason), { once: true })
        })
      }
      if (url === limited) {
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
      if (url === waiting) return { url, outputs: surround }
      if (url === failed) return { url, outputs: alternate }
      return browser.analyze(url, token, challenge)
    },
    cancel() {
      pending?.abort()
      pending = undefined
      browser.cancel()
    },
  }
  return createAnalysisQueue(session, undefined, items)
}
