import { ANALYZE_PROGRESS_STREAM_CONTENT_TYPE } from "@mediapeek/shared/analyze-progress"
import type { AsyncCommand } from "fast-check"
import {
  assert as assertProperty,
  asyncProperty,
  commands as generateCommands,
  constantFrom,
  integer,
  nat,
  scheduledModelRun,
  scheduler as createScheduler,
  string,
  tuple,
} from "fast-check"
import { afterEach, it, expect, vi } from "vitest"

import { createBrowserAnalysisSession } from "../analysis-session"
import { createAnalysisStore } from "../analysis-store"

const url = "https://example.com/file"
const initialAnalysis = { url, outputs: { json: "{}" } }
const success = (results: Record<string, string> = initialAnalysis.outputs) =>
  Response.json({ success: true, results, requestId: "result" })
const stream = (text: string) =>
  new Response(text, {
    headers: { "Content-Type": ANALYZE_PROGRESS_STREAM_CONTENT_TYPE.toUpperCase() + "; charset=utf-8" },
  })
const progress = {
  type: "progress",
  stage: "analysis_started",
  title: "Parsing",
  message: "Loading",
  requestId: "one",
} as const
const terminal = {
  type: "success",
  requestId: "one",
  results: initialAnalysis.outputs,
  warnings: ["source_size_unknown"],
}
afterEach(() => vi.restoreAllMocks())

it("preserves progress, warnings and unicode outputs across arbitrary stream boundaries", async () => {
  const fetchMock = vi.spyOn(globalThis, "fetch")
  await assertProperty(
    asyncProperty(string(), integer({ min: 1, max: 40 }), async (text, size) => {
      const events = [{ ...progress, stage: "future" }, progress, { ...terminal, results: { text: "🎬" + text } }]
      const bytes = new TextEncoder().encode(events.map((event) => JSON.stringify(event)).join("\n"))
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          for (let i = 0; i < bytes.length; i += size) {
            controller.enqueue(bytes.slice(i, i + size))
          }
          controller.close()
        },
      })
      fetchMock.mockResolvedValueOnce(new Response(body, { headers: stream("").headers }))
      const session = createBrowserAnalysisSession()
      const snapshots: Array<unknown> = []
      session.subscribe(() => snapshots.push(session.getSnapshot()))
      expect(await session.analyze(url)).toMatchObject({ outputs: { text: "🎬" + text }, warnings: terminal.warnings })
      expect(snapshots).toContainEqual({
        phase: "analyzing",
        url,
        progress: expect.objectContaining({
          stage: progress.stage,
          extraRead: false,
          title: progress.title,
          message: progress.message,
        }),
      })
    }),
    { seed: 1447 }
  )
})
it.each(["{", "{}", JSON.stringify(progress), [terminal, terminal].map((value) => JSON.stringify(value)).join("\n")])(
  "rejects incomplete or malformed streams %s",
  async (text) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(stream(text))
    const session = createBrowserAnalysisSession()
    await expect(session.analyze(url)).rejects.toThrow()
    expect(session.getSnapshot().phase).toBe("failed")
  }
)
it("disarms each deadline before backoff and verification and sends the new token", async () => {
  const clear = vi.fn()
  const delay = vi.fn(async () => {
    expect(clear).toHaveBeenCalled()
  })
  const session = createBrowserAnalysisSession({ schedule: () => clear, delay })
  const challenge = {
    success: false,
    requestId: "challenge",
    turnstileSiteKey: "site",
    error: { code: "AUTH_REQUIRED", message: "Verify", retryable: false },
  }
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValueOnce(new TypeError("Offline"))
    .mockResolvedValueOnce(Response.json(challenge, { status: 403 }))
    .mockResolvedValueOnce(success())
  const token = vi.fn(async (key?: string) => {
    expect(key).toBe("site")
    expect(clear.mock.calls.length).toBeGreaterThan(1)
    return "verified"
  })
  expect(await session.analyze(url, undefined, token)).toMatchObject(initialAnalysis)
  expect(delay).toHaveBeenCalledOnce()
  expect(token).toHaveBeenCalledOnce()
  expect(new Headers(fetchMock.mock.calls[2][1]?.headers).get("CF-Turnstile-Response")).toBe("verified")
})
it.each([
  [false, 1],
  [true, 3],
])("follows the server on whether to retry a format (retryable %s)", async (retryable, requests) => {
  const error = { code: "INTERNAL_ERROR", message: "Unreadable", retryable }
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockReset()
    .mockImplementation(async () => Response.json({ success: false, requestId: "one", error }, { status: 502 }))
  const session = createBrowserAnalysisSession({ initialAnalysis: { url, outputs: {} }, delay: async () => {} })
  await expect(session.output("text")).rejects.toThrow("Unreadable")
  expect(fetchMock).toHaveBeenCalledTimes(requests)
})
it("explains a lost connection instead of showing the browser's own error", async () => {
  vi.spyOn(globalThis, "fetch").mockReset().mockRejectedValue(new TypeError("Failed to fetch"))
  const session = createBrowserAnalysisSession({ delay: async () => {} })
  await expect(session.analyze(url)).rejects.toThrow("Check your internet connection")
  expect(session.getSnapshot()).toMatchObject({ phase: "failed", message: expect.stringContaining("Your browser") })
})
it.each(["dispose", "cancel", "deadline"])("aborts pending requests on %s", async (action) => {
  const started = Promise.withResolvers<void>()
  vi.spyOn(globalThis, "fetch").mockImplementation(
    (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal
        signal?.addEventListener("abort", () => reject(signal.reason), { once: true })
        started.resolve()
      })
  )
  const timeout = Promise.withResolvers<() => void>()
  const session = createBrowserAnalysisSession({
    initialAnalysis,
    schedule: (expire) => {
      timeout.resolve(expire)
      return () => undefined
    },
  })
  const request = action === "dispose" ? session.output("text") : session.analyze(url)
  await started.promise
  if (action === "deadline") {
    ;(await timeout.promise)()
  } else if (action === "dispose") {
    session.dispose()
  } else {
    session.cancel()
  }
  await expect(request).rejects.toMatchObject({ name: action === "deadline" ? "TimeoutError" : "AbortError" })
})

it("rejects overlapping URLs, removes the active item atomically and retries the next failure", async () => {
  const failed = Promise.withResolvers<void>(),
    done = Promise.withResolvers<void>()
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockImplementationOnce(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal
          signal?.addEventListener("abort", () => reject(signal.reason), { once: true })
        })
    )
    .mockResolvedValueOnce(
      Response.json(
        {
          success: false,
          requestId: "invalid",
          error: { code: "VALIDATION_FAILED", message: "Invalid", retryable: false },
        },
        { status: 400 }
      )
    )
    .mockResolvedValueOnce(success())
  const analysisStore = createAnalysisStore(createBrowserAnalysisSession())
  analysisStore.activate()
  analysisStore.subscribe(() => {
    const { items, activeItemId } = analysisStore.getSnapshot()
    expect(items.filter((item) => item.status === "analyzing").map((item) => item.id)).toEqual(
      activeItemId ? [activeItemId] : []
    )
    if (items[0]?.status === "error") {
      failed.resolve()
    }
    if (items[0]?.status === "done") {
      done.resolve()
    }
  })
  expect(analysisStore.add(url, "token").kind).toBe("started")
  expect(analysisStore.add("invalid").kind).toBe("error")
  expect(analysisStore.add(url).kind).toBe("duplicate")
  expect(analysisStore.add(url + "2").kind).toBe("error")
  expect(analysisStore.getSnapshot().items).toHaveLength(1)
  expect(fetchMock).toHaveBeenCalledOnce()
  analysisStore.remove(analysisStore.getSnapshot().items[0].id)
  expect(analysisStore.getSnapshot().activeItemId).toBeNull()
  expect(analysisStore.add(url + "2").kind).toBe("started")
  await failed.promise
  expect(new Headers(fetchMock.mock.calls[1][1]?.headers).has("CF-Turnstile-Response")).toBe(false)
  analysisStore.retry(analysisStore.getSnapshot().items[0].id)
  await done.promise
  expect(analysisStore.getSnapshot().items[0].analysis?.url).toBe(url + "2")
  analysisStore.dispose()
})

it("merges concurrent lazy outputs and caches empty values in either completion order", async () => {
  await assertProperty(
    asyncProperty(string(), string(), createScheduler(), async (text, json, scheduler) => {
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockReturnValueOnce(scheduler.schedule(Promise.resolve(success({ text })), "text"))
        .mockReturnValueOnce(scheduler.schedule(Promise.resolve(success({ json })), "json"))
      const session = createBrowserAnalysisSession({ initialAnalysis: { url, outputs: {} } })
      try {
        const a = session.output("text"),
          b = session.output("json")
        const duplicate = session.output("text")
        await scheduler.waitAll()
        expect(await duplicate).toBe(text)
        expect(await Promise.all([a, b])).toEqual([text, json])
        expect(session.getSnapshot()).toMatchObject({ analysis: { outputs: { text, json } } })
        expect(await session.output("text")).toBe(text)
        expect(fetchSpy).toHaveBeenCalledTimes(2)
      } finally {
        fetchSpy.mockRestore()
        session.dispose()
      }
    }),
    { seed: 7103 }
  )
})

it("preserves analysis history through arbitrary removals and effect replays", async () => {
  type Model = { urls: Array<string> }
  type Store = ReturnType<typeof createAnalysisStore>
  const command = tuple(constantFrom("add", "remove", "remount"), nat(4)).map(
    ([action, id]): AsyncCommand<Model, Store> => {
      const target = url + String(id)
      return {
        check: () => true,
        toString: () => action + " " + target,
        async run(model, analysisStore) {
          if (action === "add") {
            analysisStore.add(target)
            if (!model.urls.length) {
              model.urls.push(target)
            }
          } else if (action === "remove") {
            const item = analysisStore.getSnapshot().items.find((value) => value.url === target)
            if (item) {
              analysisStore.remove(item.id)
            }
            model.urls = model.urls.filter((value) => value !== target)
          } else {
            analysisStore.dispose()
            analysisStore.activate()
          }
          const { items, activeItemId } = analysisStore.getSnapshot()
          expect(items.map((item) => item.url)).toEqual(model.urls)
          expect(items.filter((item) => item.status === "analyzing").map((item) => item.id)).toEqual(
            activeItemId ? [activeItemId] : []
          )
        },
      }
    }
  )
  await assertProperty(
    asyncProperty(createScheduler(), generateCommands([command], { maxCommands: 25 }), async (scheduler, commands) => {
      const pending = Promise.withResolvers<typeof initialAnalysis>()
      const analysisStore = createAnalysisStore({ ...createBrowserAnalysisSession(), analyze: () => pending.promise })
      analysisStore.activate()
      try {
        await scheduledModelRun(scheduler, () => ({ model: { urls: [] }, real: analysisStore }), commands)
      } finally {
        analysisStore.dispose()
        pending.resolve(initialAnalysis)
      }
    }),
    { seed: 9591 }
  )
})

it("keeps a removed report out of the history when progress and completion race removal", async () => {
  await assertProperty(
    asyncProperty(createScheduler(), async (scheduler) => {
      const session = createBrowserAnalysisSession()
      const completion = scheduler.schedule(Promise.resolve(initialAnalysis), "completion")
      const listeners = new Set<() => void>()
      const analysisStore = createAnalysisStore({
        ...session,
        analyze: () => completion,
        getSnapshot: () => ({ phase: "analyzing", url, progress }),
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      })
      analysisStore.activate()
      try {
        analysisStore.add(url)
        const { id } = analysisStore.getSnapshot().items[0]
        const remove = scheduler.schedule(Promise.resolve(), "remove").then(() => analysisStore.remove(id))
        const notify = scheduler.schedule(Promise.resolve(), "progress").then(() => {
          for (const listener of listeners) listener()
        })
        await scheduler.waitAll()
        expect(await remove).toBe(true)
        await notify
        expect(analysisStore.getSnapshot()).toEqual({ items: [], activeItemId: null })
      } finally {
        analysisStore.dispose()
        session.dispose()
      }
    }),
    { seed: 9531 }
  )
})
