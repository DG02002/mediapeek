import type { AnalysisProgress, AnalysisResult, AnalysisSession } from "./analysis-session"

type AnalysisQueueItemStatus = "queued" | "analyzing" | "done" | "error"
export interface AnalysisQueueItem {
  readonly id: string
  readonly url: string
  readonly status: AnalysisQueueItemStatus
  readonly progress?: AnalysisProgress
  readonly analysis?: AnalysisResult
  readonly message?: string
}

type AnalysisQueueResult =
  | { kind: "queued" | "duplicate"; itemId: string; url: string }
  | { kind: "error"; url?: string; message: string }
export interface AnalysisQueueSnapshot {
  readonly items: ReadonlyArray<AnalysisQueueItem>
  readonly activeItemId: string | null
}

export interface AnalysisQueue {
  getSnapshot: () => AnalysisQueueSnapshot
  subscribe: (listener: () => void) => () => void
  add(
    rawUrls: string,
    turnstileToken?: string,
    requestTurnstileToken?: () => Promise<string | null>
  ): ReadonlyArray<AnalysisQueueResult>
  retry(
    itemId: string,
    turnstileToken?: string,
    requestTurnstileToken?: () => Promise<string | null>
  ): AnalysisQueueResult
  remove(itemId: string): boolean
  activate(): void
  dispose(): void
}

const normalizeUrl = (value: string): string | undefined => {
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined
    return parsed.href
  } catch {
    return undefined
  }
}

export type QueueEvent =
  | { type: "add"; item: AnalysisQueueItem }
  | { type: "remove" | "start" | "retry" | "cancel"; id: string }
  | { type: "success"; id: string; analysis: AnalysisResult }
  | { type: "failure"; id: string; message: string }
  | { type: "progress"; id: string; progress: AnalysisProgress }
export function transitionQueue(state: AnalysisQueueSnapshot, event: QueueEvent): AnalysisQueueSnapshot {
  if (event.type === "add") {
    if (event.item.status !== "queued" || state.items.some((item) => item.id === event.item.id)) {
      return state
    }
    return { ...state, items: [...state.items, event.item] }
  }
  const items = state.items.flatMap((item): Array<AnalysisQueueItem> => {
    if (item.id !== event.id) return [item]
    if (event.type === "remove") return []
    const queued: AnalysisQueueItem = { id: item.id, url: item.url, status: "queued" }
    if (event.type === "retry" && item.status === "error") return [queued]
    if (event.type === "start" && item.status === "queued" && !state.activeItemId) {
      return [{ ...queued, status: "analyzing" }]
    }
    if (item.status !== "analyzing") return [item]
    switch (event.type) {
      case "success":
        return [{ ...queued, status: "done", analysis: event.analysis }]
      case "failure":
        return [{ ...queued, status: "error", message: event.message }]
      case "progress":
        return [{ ...item, progress: event.progress }]
      case "cancel":
        return [queued]
      case "start":
      case "retry":
        break
    }
    return [item]
  })
  return { items, activeItemId: items.find((item) => item.status === "analyzing")?.id ?? null }
}

export function createAnalysisQueue(
  session: AnalysisSession,
  createId: () => string = () => crypto.randomUUID(),
  items: ReadonlyArray<AnalysisQueueItem> = []
): AnalysisQueue {
  let snapshot: AnalysisQueueSnapshot = { items, activeItemId: null }
  const listeners = new Set<() => void>()
  type Challenge = Parameters<AnalysisSession["analyze"]>[2]
  const authorization = new Map<string, { token?: string; challenge?: Challenge }>()
  let unsubscribe: (() => void) | undefined
  let running = false
  let disposed = false
  function publish(next: AnalysisQueueSnapshot) {
    snapshot = next
    for (const listener of listeners) {
      listener()
    }
  }
  function dispatch(event: QueueEvent) {
    publish(transitionQueue(snapshot, event))
  }
  function nextItem() {
    return disposed ? undefined : snapshot.items.find((item) => item.status === "queued")
  }
  async function processQueue() {
    if (running) return
    running = true
    try {
      for (let item = nextItem(); item; item = nextItem()) {
        const { id, url } = item
        const auth = authorization.get(id)
        dispatch({ type: "start", id })
        if (snapshot.activeItemId !== id) continue
        try {
          const analysis = await session.analyze(url, auth?.token, auth?.challenge)
          if (snapshot.activeItemId === id) {
            dispatch({ type: "success", id, analysis })
          }
        } catch (error) {
          if (snapshot.activeItemId === id) {
            dispatch({ type: "failure", id, message: error instanceof Error ? error.message : "Analysis failed." })
          }
        } finally {
          if (authorization.get(id) === auth) {
            authorization.delete(id)
          }
        }
      }
    } finally {
      running = false
    }
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    add(raw, token, challenge) {
      const urls = raw
        .split(/\r?\n/u)
        .map((line) => line.trim())
        .filter(Boolean)
      if (!urls.length) return [{ kind: "error", message: "Enter a media URL." }]
      const known = new Map(snapshot.items.map((item) => [normalizeUrl(item.url), item.id]))
      let next = snapshot
      const results = urls.map((url): AnalysisQueueResult => {
        const canonical = normalizeUrl(url)
        if (!canonical) {
          return { kind: "error", url, message: "Enter a valid media URL." }
        }
        const duplicate = known.get(canonical)
        if (duplicate) return { kind: "duplicate", url, itemId: duplicate }
        const id = createId()
        known.set(canonical, id)
        authorization.set(id, { token, challenge })
        token = undefined
        next = transitionQueue(next, { type: "add", item: { id, url, status: "queued" } })
        return { kind: "queued", itemId: id, url }
      })
      if (next !== snapshot) {
        publish(next)
        void processQueue()
      }
      return results
    },
    retry(id, token, challenge) {
      const item = snapshot.items.find((entry) => entry.id === id)
      if (item?.status !== "error") {
        return { kind: "error", message: "This analysis cannot be retried." }
      }
      authorization.set(id, { token, challenge })
      dispatch({ type: "retry", id })
      void processQueue()
      return { kind: "queued", itemId: id, url: item.url }
    },
    remove(id) {
      if (!snapshot.items.some((item) => item.id === id)) return false
      authorization.delete(id)
      const active = snapshot.activeItemId === id
      dispatch({ type: "remove", id })
      if (active) {
        session.cancel()
      }
      return true
    },
    activate() {
      if (unsubscribe) return
      disposed = false
      unsubscribe = session.subscribe(() => {
        const id = snapshot.activeItemId
        const state = session.getSnapshot()
        if (id && state.phase === "analyzing" && state.progress) {
          dispatch({ type: "progress", id, progress: state.progress })
        }
      })
      void processQueue()
    },
    dispose() {
      disposed = true
      unsubscribe?.()
      unsubscribe = undefined
      const id = snapshot.activeItemId
      if (id) {
        const challenge = authorization.get(id)?.challenge
        authorization.set(id, { challenge })
        dispatch({ type: "cancel", id })
      }
      session.cancel()
    },
  }
}
