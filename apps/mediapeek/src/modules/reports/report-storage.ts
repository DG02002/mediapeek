import type { AnalysisOutputId, AnalysisOutputResults } from "@mediapeek/shared/analysis-output-formats"
import { record, validWarnings } from "@mediapeek/shared/analyze-contract"
import type { AnalyzeWarningCode } from "@mediapeek/shared/analyze-contract"
import { isStreamEvent } from "@mediapeek/shared/analyze-progress"

import type { AnalysisProgress } from "~/modules/analysis/analysis-session"
import { validTimings } from "~/modules/analysis/analysis-timing"
import type { Timings } from "~/modules/analysis/analysis-timing"

const DATABASE_NAME = import.meta.env.DEV && import.meta.env.VITE_DEV_SEED === "1" ? "mediapeek-dev-seed" : "mediapeek"
const DATABASE_VERSION = 1
const REPORT_STORE_NAME = "reports"
const STORAGE_BLOCKED =
  "Your browser couldn’t open the saved reports. Reload the page. If that doesn’t help, check that your browser allows MediaPeek to store data."
type ReportStatus = "queued" | "analyzing" | "done" | "error" | "interrupted"
export interface SharedLink {
  url: string
  expiresAt: number
  digest: string
}
export interface StoredReport {
  sharedLinks?: Partial<Record<AnalysisOutputId, SharedLink>>
  failedStep?: keyof Timings
  timings?: Timings
  status: ReportStatus
  updatedAt: number
  recoveryCount: number
  id: string
  sourceUrl: string
  filename: string
  analyzedAt: string
  failure?: string
  outputs: AnalysisOutputResults
  warnings?: ReadonlyArray<AnalyzeWarningCode>
}
type NewStoredReport = Omit<StoredReport, "id" | "status" | "updatedAt" | "recoveryCount"> &
  Partial<Pick<StoredReport, "id" | "status" | "updatedAt" | "recoveryCount">>
export interface StoredReportsSnapshot {
  readonly reports: ReadonlyArray<StoredReport>
  readonly isLoading: boolean
  readonly error: string | null
}

export interface StoredReportsStore {
  getServerSnapshot: () => StoredReportsSnapshot
  getSnapshot: () => StoredReportsSnapshot
  subscribe: (listener: () => void) => () => void
  list: () => Promise<void>
  save: (report: NewStoredReport) => Promise<StoredReport>
  delete: (id: string) => Promise<void>
}

let connection: Promise<IDBDatabase> | undefined
function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    let blocked = false
    request.onblocked = () => {
      blocked = true
      reject(
        new Error(
          "MediaPeek is open in another tab that uses an older version. Close the other MediaPeek tabs, then reload this page."
        )
      )
    }
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(REPORT_STORE_NAME)) {
        db.createObjectStore(REPORT_STORE_NAME, { keyPath: "id" }).createIndex("analyzedAt", "analyzedAt")
      }
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      if (blocked) {
        db.close()
        return
      }
      db.onclose = db.onversionchange = () => {
        db.close()
        connection = undefined
      }
      resolve(db)
    }
  })
}
async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  connection ??= openDatabase().catch((error: unknown) => {
    connection = undefined
    throw error
  })
  const db = await connection
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(REPORT_STORE_NAME, mode)
    const request = run(tx.objectStore(REPORT_STORE_NAME))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error ?? new Error(STORAGE_BLOCKED))
  })
}
function validReport(value: unknown): value is NewStoredReport & { id: string } {
  return (
    record(value) &&
    "id" in value &&
    typeof value.id === "string" &&
    "sourceUrl" in value &&
    typeof value.sourceUrl === "string" &&
    "filename" in value &&
    typeof value.filename === "string" &&
    "analyzedAt" in value &&
    typeof value.analyzedAt === "string" &&
    (!("failure" in value) || typeof value.failure === "string") &&
    (!("status" in value) ||
      ["queued", "analyzing", "done", "error", "interrupted"].some((status) => status === value.status)) &&
    (!("updatedAt" in value) || typeof value.updatedAt === "number") &&
    (!("recoveryCount" in value) ||
      (typeof value.recoveryCount === "number" &&
        Number.isSafeInteger(value.recoveryCount) &&
        value.recoveryCount >= 0)) &&
    (!("timings" in value) || validTimings(value.timings)) &&
    "outputs" in value &&
    record(value.outputs) &&
    Object.values(value.outputs).every((output) => typeof output === "string" || output === undefined) &&
    (!("warnings" in value) || validWarnings(value.warnings))
  )
}
function normalize(report: NewStoredReport & { id: string }): StoredReport {
  return {
    ...report,
    status: report.status ?? (report.failure === undefined ? "done" : "error"),
    updatedAt: report.updatedAt ?? (Date.parse(report.analyzedAt) || 0),
    recoveryCount: report.recoveryCount ?? 0,
  }
}
const SERVER_SNAPSHOT: StoredReportsSnapshot = { reports: [], isLoading: true, error: null }
const toStorageErrorMessage = (cause: unknown) =>
  cause instanceof Error && !(cause instanceof DOMException) ? cause.message : STORAGE_BLOCKED
let snapshot = SERVER_SNAPSHOT
let latestListRequest = 0
const listeners = new Set<() => void>()
function publish(reports: ReadonlyArray<StoredReport>, error: string | null = null) {
  snapshot = { reports, isLoading: false, error }
  for (const listener of listeners) {
    listener()
  }
}
const newestFirst = (a: StoredReport, b: StoredReport) => b.analyzedAt.localeCompare(a.analyzedAt)
export async function loadReports() {
  const id = ++latestListRequest
  try {
    const rows: Array<unknown> = await transact("readonly", (store) => store.getAll())
    const reports = rows.flatMap((row) => (validReport(row) ? [normalize(row)] : [])).sort(newestFirst)
    if (id === latestListRequest) publish(reports)
    return reports
  } catch (error) {
    if (id === latestListRequest) {
      publish(snapshot.reports, toStorageErrorMessage(error))
    }
    return []
  }
}
async function list() {
  await loadReports()
}
async function save(report: NewStoredReport) {
  const stored = normalize({ ...report, id: report.id ?? crypto.randomUUID() })
  await transact("readwrite", (store) => store.put(stored))
  await committed(stored)
  return stored
}
async function committed(stored: StoredReport) {
  broadcast({ type: "updated", id: stored.id })
  if (snapshot.isLoading || snapshot.error) await list()
  else {
    latestListRequest++
    publish([stored, ...snapshot.reports.filter((row) => row.id !== stored.id)].sort(newestFirst))
  }
}
async function remove(id: string) {
  await transact("readwrite", (store) => store.delete(id))
  latestListRequest++
  publish(snapshot.reports.filter((report) => report.id !== id))
  broadcast({ type: "deleted", id })
}
export const reportStorageStore: StoredReportsStore = {
  getServerSnapshot: () => SERVER_SNAPSHOT,
  getSnapshot: () => snapshot,
  subscribe: (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  list,
  save,
  delete: remove,
}

export async function clearStoredReports() {
  await transact("readwrite", (store) => store.clear())
  latestListRequest++
  publish([])
  for (const notify of subscribers) notify({ type: "deleted", id: "*" })
  broadcast({ type: "deleted", id: "*" })
}

export async function readStoredReport(id: string) {
  const row: unknown = await transact("readonly", (store) => store.get(id))
  return validReport(row) ? normalize(row) : undefined
}

export async function changeReport(
  id: string,
  change: (current: StoredReport | undefined) => StoredReport | undefined
) {
  let changed: StoredReport | undefined
  await transact("readwrite", (store) => {
    const request: IDBRequest<unknown> = store.get(id)
    request.onsuccess = () => {
      const raw = request.result
      changed = change(validReport(raw) ? normalize(raw) : undefined)
      if (changed) store.put(changed)
    }
    return request
  })
  if (changed) await committed(changed)
  return changed
}

type ReportEvent =
  | { type: "updated" | "deleted"; id: string }
  | { type: "progress"; id: string; progress: AnalysisProgress }
let channel: BroadcastChannel | undefined
const subscribers = new Set<(event: ReportEvent) => void>()
const channelName = DATABASE_NAME === "mediapeek" ? "mediapeek-reports" : "mediapeek-dev-seed-reports"
function broadcast(event: ReportEvent) {
  if (typeof BroadcastChannel === "undefined") return
  try {
    const sender = channel ?? new BroadcastChannel(channelName)
    sender.postMessage(event)
    if (!channel) sender.close()
  } catch {
    // Storage remains usable when the browser blocks cross-tab messaging.
  }
}
export function sendProgress(id: string, progress: AnalysisProgress) {
  broadcast({ type: "progress", id, progress })
}
export function listenForReports(listener: (event: ReportEvent) => void) {
  subscribers.add(listener)
  if (!channel && typeof BroadcastChannel !== "undefined") {
    try {
      channel = new BroadcastChannel(channelName)
      channel.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (!record(data) || !("id" in data) || !("type" in data) || typeof data.id !== "string") return
        const { id, type } = data
        const progress = "progress" in data ? data.progress : null
        let event: ReportEvent
        if (
          type === "progress" &&
          record(progress) &&
          "title" in progress &&
          "message" in progress &&
          typeof progress.title === "string" &&
          typeof progress.message === "string"
        ) {
          const candidate = { ...progress, type: "progress", requestId: id }
          const details: AnalysisProgress = isStreamEvent(candidate)
            ? {
                title: candidate.title,
                message: candidate.message,
                stage: candidate.stage,
                extraRead: "extraRead" in progress && progress.extraRead === true,
              }
            : { title: progress.title, message: progress.message }
          event = {
            type,
            id,
            progress:
              "timings" in progress &&
              validTimings(progress.timings) &&
              "observedAt" in progress &&
              typeof progress.observedAt === "number"
                ? { ...details, timings: progress.timings, observedAt: progress.observedAt }
                : details,
          }
        } else if (type === "updated" || type === "deleted") {
          event = { type, id }
          void list()
        } else return
        for (const notify of subscribers) notify(event)
      }
    } catch {
      // Cross-tab messaging can be disabled independently of IndexedDB.
    }
  }
  return () => {
    subscribers.delete(listener)
    if (!subscribers.size) {
      channel?.close()
      channel = undefined
    }
  }
}
