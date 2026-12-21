import type { AnalysisOutputResults } from "@mediapeek/shared/analysis-output-formats"
import { record, validWarnings } from "@mediapeek/shared/analyze-contract"
import type { AnalyzeWarningCode } from "@mediapeek/shared/analyze-contract"

const DATABASE_NAME = import.meta.env.DEV && import.meta.env.VITE_DEV_SEED === "1" ? "mediapeek-dev-seed" : "mediapeek"
const DATABASE_VERSION = 1
const REPORT_STORE_NAME = "reports"
export interface StoredReport {
  id: string
  sourceUrl: string
  filename: string
  analyzedAt: string
  outputs: AnalysisOutputResults
  warnings?: ReadonlyArray<AnalyzeWarningCode>
}
type NewStoredReport = Omit<StoredReport, "id">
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
      reject(new Error("Close other MediaPeek tabs and reopen saved reports."))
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
    tx.onabort = () => reject(tx.error ?? new Error("Report storage transaction aborted."))
  })
}
function validReport(value: unknown): value is StoredReport {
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
    "outputs" in value &&
    record(value.outputs) &&
    Object.values(value.outputs).every((output) => typeof output === "string" || output === undefined) &&
    (!("warnings" in value) || validWarnings(value.warnings))
  )
}
const SERVER_SNAPSHOT: StoredReportsSnapshot = { reports: [], isLoading: true, error: null }
const toStorageErrorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : "Unable to read saved reports."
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
async function list() {
  const id = ++latestListRequest
  try {
    const rows: Array<unknown> = await transact("readonly", (store) => store.getAll())
    if (id === latestListRequest) {
      publish(rows.filter(validReport).sort(newestFirst))
    }
  } catch (error) {
    if (id === latestListRequest) {
      publish(snapshot.reports, toStorageErrorMessage(error))
    }
  }
}
async function save(report: NewStoredReport) {
  if (snapshot.isLoading || snapshot.error) {
    await list()
  }
  const stored = { ...report, id: crypto.randomUUID() }
  await transact("readwrite", (store) => store.add(stored))
  latestListRequest++
  publish([stored, ...snapshot.reports].sort(newestFirst))
  return stored
}
async function remove(id: string) {
  await transact("readwrite", (store) => store.delete(id))
  latestListRequest++
  publish(snapshot.reports.filter((report) => report.id !== id))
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
