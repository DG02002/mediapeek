import "fake-indexeddb/auto"
import fc from "fast-check"
import { it, expect } from "vitest"

import { reportStorageStore as store } from "../report-storage"
it("retains every output across reload and publishes writes without loading flashes", async () => {
  await store.list()
  const loading: Array<boolean> = []
  const unsubscribe = store.subscribe(() =>
    loading.push(store.getSnapshot().isLoading)
  )
  try {
    await fc.assert(
      fc.asyncProperty(fc.string(), fc.string(), async (text, xml) => {
        const report = await store.save({
          sourceUrl: "https://example.org/movie",
          filename: "movie",
          analyzedAt: new Date().toISOString(),
          outputs: { json: "{}", text, xml },
        })
        expect(store.getSnapshot().reports).toEqual([report])
        await store.list()
        expect(store.getSnapshot().reports).toEqual([report])
        await store.delete(report.id)
        expect(store.getSnapshot().reports).toEqual([])
        await store.list()
        expect(store.getSnapshot().reports).toEqual([])
      })
    )
    expect(loading).not.toContain(true)
  } finally {
    unsubscribe()
  }
})
