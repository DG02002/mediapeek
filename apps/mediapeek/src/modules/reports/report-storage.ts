import type { AnalysisOutputResults } from "@mediapeek/shared/analysis-output-formats"
import { record, validWarnings } from "@mediapeek/shared/analyze-contract"
import type { AnalyzeWarningCode } from "@mediapeek/shared/analyze-contract"
const DATABASE_NAME = "mediapeek"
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

const openReportDatabase = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)

    let blocked = false
    request.addEventListener("blocked", () => {
      blocked = true
      reject(new Error("Close other MediaPeek tabs and reopen saved reports."))
    })
    request.addEventListener("upgradeneeded", () => {
      const database = request.result

      if (!database.objectStoreNames.contains(REPORT_STORE_NAME)) {
        const reports = database.createObjectStore(REPORT_STORE_NAME, {
          keyPath: "id",
        })

        reports.createIndex("analyzedAt", "analyzedAt", { unique: false })
      }
    })

    request.addEventListener(
      "error",
      () => reject(request.error ?? new Error("Unable to open saved reports.")),
      { once: true }
    )

    request.addEventListener(
      "success",
      () => {
        const database = request.result
        if (blocked) {
          database.close()
          return
        }
        const reset = () => {
          database.close()
          connection = undefined
        }
        database.addEventListener("versionchange", reset)
        database.addEventListener("close", reset)
        resolve(database)
      },
      { once: true }
    )
  })
let connection: Promise<IDBDatabase> | undefined
const waitForRequest = <Value>(request: IDBRequest<Value>) =>
  new Promise<Value>((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result), {
      once: true,
    })
    request.addEventListener(
      "error",
      () =>
        reject(
          request.error ?? new Error("The report storage request failed.")
        ),
      { once: true }
    )
  })

const waitForTransaction = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.addEventListener("complete", () => resolve(), { once: true })
    transaction.addEventListener(
      "abort",
      () =>
        reject(
          transaction.error ?? new Error("Saving the report was aborted.")
        ),
      { once: true }
    )
    transaction.addEventListener(
      "error",
      () =>
        reject(transaction.error ?? new Error("Unable to save the report.")),
      { once: true }
    )
  })

const withReportStore = async <Value>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<Value>
): Promise<Value> => {
  connection ??= openReportDatabase().catch((error: unknown) => {
    connection = undefined
    throw error
  })
  const database = await connection
  const transaction = database.transaction(REPORT_STORE_NAME, mode)
  const completed = waitForTransaction(transaction)

  try {
    const value = await run(transaction.objectStore(REPORT_STORE_NAME))
    await completed

    return value
  } catch (error) {
    await completed.catch(() => undefined)

    throw error
  }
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
    Object.values(value.outputs).every(
      (output) => typeof output === "string" || output === undefined
    ) &&
    (!("warnings" in value) || validWarnings(value.warnings))
  )
}
const readReports = async (): Promise<ReadonlyArray<StoredReport>> =>
  withReportStore("readonly", async (store) => {
    const values = await waitForRequest<Array<unknown>>(store.getAll())

    return values
      .filter(validReport)
      .toSorted((first, second) =>
        second.analyzedAt.localeCompare(first.analyzedAt)
      )
  })

const saveReportToDatabase = async (
  report: NewStoredReport
): Promise<StoredReport> => {
  const stored: StoredReport = {
    ...report,
    id: crypto.randomUUID(),
  }

  return withReportStore("readwrite", async (store) => {
    await waitForRequest(store.add(stored))

    return stored
  })
}

const deleteReportFromDatabase = async (id: string): Promise<void> =>
  withReportStore("readwrite", async (store) => {
    await waitForRequest(store.delete(id))
  })

const SERVER_SNAPSHOT: StoredReportsSnapshot = {
  reports: [],
  isLoading: true,
  error: null,
}

const toStorageErrorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : "Unable to read saved reports."

let snapshot = SERVER_SNAPSHOT
let latestListRequest = 0
const listeners = new Set<() => void>()

const publish = (nextSnapshot: StoredReportsSnapshot) => {
  snapshot = nextSnapshot

  for (const listener of listeners) {
    listener()
  }
}

const list = async () => {
  const requestId = ++latestListRequest
  publish({ ...snapshot, error: null })

  try {
    const reports = await readReports()

    if (requestId === latestListRequest) {
      publish({ reports, isLoading: false, error: null })
    }
  } catch (error) {
    if (requestId === latestListRequest) {
      publish({
        ...snapshot,
        isLoading: false,
        error: toStorageErrorMessage(error),
      })
    }
  }
}

const save = async (report: NewStoredReport) => {
  if (snapshot.isLoading || snapshot.error) {
    await list()
  }
  const stored = await saveReportToDatabase(report)

  latestListRequest++
  publish({
    reports: [
      stored,
      ...snapshot.reports.filter((report) => report.id !== stored.id),
    ].sort((first, second) =>
      second.analyzedAt.localeCompare(first.analyzedAt)
    ),
    isLoading: false,
    error: null,
  })
  return stored
}

const remove = async (id: string) => {
  await deleteReportFromDatabase(id)
  latestListRequest++
  publish({
    ...snapshot,
    reports: snapshot.reports.filter((report) => report.id !== id),
    isLoading: false,
    error: null,
  })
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
