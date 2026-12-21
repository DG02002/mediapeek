import { useEffect, useSyncExternalStore } from "react"

import { seed } from "~/dev/runtime"

import { reportStorageStore } from "./report-storage"
import type { StoredReportsStore, StoredReportsSnapshot } from "./report-storage"

export const useStoredReports = (
  store: StoredReportsStore = seed?.previewStore ?? reportStorageStore
): StoredReportsSnapshot => {
  useEffect(() => {
    void store.list()
  }, [store])
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot)
  return snapshot
}
