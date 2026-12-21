import { ANALYZE_PROGRESS_STREAM_CONTENT_TYPE } from "@mediapeek/shared/analyze-progress"
import fc from "fast-check"
import { afterEach, it, expect, vi } from "vitest"

import { createAnalysisQueue } from "../analysis-queue"
import { createBrowserAnalysisSession } from "../analysis-session"

const url = "https://example.com/file"
const initialAnalysis = { url, outputs: { json: "{}" } }
const success = (results: Record<string, string> = initialAnalysis.outputs) =>
  Response.json({ success: true, results, requestId: "result" })
const stream = (text: string) =>
  new Response(text, {
    headers: { "Content-Type": ANALYZE_PROGRESS_STREAM_CONTENT_TYPE.toUpperCase() + "; charset=utf-8" },
  })
const progress = { type: "progress", stage: "analysis_started", title: "Parsing", message: "Loading", requestId: "one" }
const terminal = {
  type: "success",
  requestId: "one",
  results: initialAnalysis.outputs,
  warnings: ["source_size_unknown"],
}
afterEach(() => vi.restoreAllMocks())

it("preserves progress, warnings and unicode outputs across arbitrary stream boundaries", async () => {
  const fetchMock = vi.spyOn(globalThis, "fetch")
  await fc.assert(
    fc.asyncProperty(fc.string(), fc.integer({ min: 1, max: 40 }), async (text, size) => {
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
        progress: { title: progress.title, message: progress.message },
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

it("serializes accepted URLs, removes the active item atomically and retries the next failure", async () => {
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
  const queue = createAnalysisQueue(createBrowserAnalysisSession())
  queue.activate()
  queue.subscribe(() => {
    const { items, activeItemId } = queue.getSnapshot()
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
  expect(queue.add([url, "invalid", url, url + "2"].join("\n"), "token").map((result) => result.kind)).toEqual([
    "queued",
    "error",
    "duplicate",
    "queued",
  ])
  expect(fetchMock).toHaveBeenCalledOnce()
  queue.remove(queue.getSnapshot().items[0].id)
  expect(queue.getSnapshot().activeItemId).toBeNull()
  await failed.promise
  expect(new Headers(fetchMock.mock.calls[1][1]?.headers).has("CF-Turnstile-Response")).toBe(false)
  queue.retry(queue.getSnapshot().items[0].id)
  await done.promise
  expect(queue.getSnapshot().items[0].analysis?.url).toBe(url + "2")
  queue.dispose()
})

it("merges concurrent lazy outputs and caches empty values in either completion order", async () => {
  await fc.assert(
    fc.asyncProperty(fc.string(), fc.string(), fc.scheduler(), async (text, xml, scheduler) => {
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockReturnValueOnce(scheduler.schedule(Promise.resolve(success({ text })), "text"))
        .mockReturnValueOnce(scheduler.schedule(Promise.resolve(success({ xml })), "xml"))
      const session = createBrowserAnalysisSession({ initialAnalysis })
      try {
        const a = session.output("text"),
          b = session.output("xml")
        const duplicate = session.output("text")
        await scheduler.waitAll()
        expect(await duplicate).toBe(text)
        expect(await Promise.all([a, b])).toEqual([text, xml])
        expect(session.getSnapshot()).toMatchObject({ analysis: { outputs: { json: "{}", text, xml } } })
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

it("preserves queue membership through arbitrary removals and effect replays", async () => {
  type Model = { urls: Array<string> }
  type Queue = ReturnType<typeof createAnalysisQueue>
  const command = fc
    .tuple(fc.constantFrom("add", "remove", "remount"), fc.nat(4))
    .map(([action, id]): fc.AsyncCommand<Model, Queue> => {
      const target = url + String(id)
      return {
        check: () => true,
        toString: () => action + " " + target,
        async run(model, queue) {
          if (action === "add") {
            queue.add(target)
            if (!model.urls.includes(target)) {
              model.urls.push(target)
            }
          } else if (action === "remove") {
            const item = queue.getSnapshot().items.find((value) => value.url === target)
            if (item) {
              queue.remove(item.id)
            }
            model.urls = model.urls.filter((value) => value !== target)
          } else {
            queue.dispose()
            queue.activate()
          }
          const { items, activeItemId } = queue.getSnapshot()
          expect(items.map((item) => item.url)).toEqual(model.urls)
          expect(items.filter((item) => item.status === "analyzing").map((item) => item.id)).toEqual(
            activeItemId ? [activeItemId] : []
          )
        },
      }
    })
  await fc.assert(
    fc.asyncProperty(fc.scheduler(), fc.commands([command], { maxCommands: 25 }), async (scheduler, commands) => {
      const pending = Promise.withResolvers<typeof initialAnalysis>()
      const queue = createAnalysisQueue({ ...createBrowserAnalysisSession(), analyze: () => pending.promise })
      queue.activate()
      try {
        await fc.scheduledModelRun(scheduler, () => ({ model: { urls: [] }, real: queue }), commands)
      } finally {
        queue.dispose()
        pending.resolve(initialAnalysis)
      }
    }),
    { seed: 9591 }
  )
})

it("keeps a removed report out of the queue when progress and completion race removal", async () => {
  await fc.assert(
    fc.asyncProperty(fc.scheduler(), async (scheduler) => {
      const session = createBrowserAnalysisSession()
      const completion = scheduler.schedule(Promise.resolve(initialAnalysis), "completion")
      const listeners = new Set<() => void>()
      const queue = createAnalysisQueue({
        ...session,
        analyze: () => completion,
        getSnapshot: () => ({ phase: "analyzing", url, progress }),
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      })
      queue.activate()
      try {
        queue.add(url)
        const { id } = queue.getSnapshot().items[0]
        const remove = scheduler.schedule(Promise.resolve(), "remove").then(() => queue.remove(id))
        const notify = scheduler.schedule(Promise.resolve(), "progress").then(() => {
          for (const listener of listeners) listener()
        })
        await scheduler.waitAll()
        expect(await remove).toBe(true)
        await notify
        expect(queue.getSnapshot()).toEqual({ items: [], activeItemId: null })
      } finally {
        queue.dispose()
        session.dispose()
      }
    }),
    { seed: 9531 }
  )
})
