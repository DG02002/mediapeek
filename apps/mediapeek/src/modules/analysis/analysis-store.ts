import { MEDIAPEEK_PROBLEM_MESSAGE } from "@mediapeek/shared/constants"

import type { AnalysisProgress, AnalysisResult, AnalysisSession } from "./analysis-session"
import type { Timings } from "./analysis-timing"
import type { ReportJob } from "./report-job"

type AnalysisItemStatus = "analyzing" | "done" | "error"
export interface AnalysisItem {
  readonly id: string
  readonly url: string
  readonly status: AnalysisItemStatus
  readonly progress?: AnalysisProgress
  readonly analysis?: AnalysisResult
  readonly timings?: Timings
  readonly failedStep?: keyof Timings
  readonly message?: string
}

type AnalysisStoreResult =
  | { kind: "started" | "duplicate"; itemId: string; url: string }
  | { kind: "error"; url?: string; message: string }
export interface AnalysisStoreSnapshot {
  readonly items: ReadonlyArray<AnalysisItem>
  readonly activeItemId: string | null
}

export interface AnalysisStore {
  getSnapshot: () => AnalysisStoreSnapshot
  subscribe: (listener: () => void) => () => void
  add(
    rawUrl: string,
    turnstileToken?: string,
    requestTurnstileToken?: () => Promise<string | null>
  ): AnalysisStoreResult
  retry(
    itemId: string,
    turnstileToken?: string,
    requestTurnstileToken?: () => Promise<string | null>,
    storedUrl?: string,
    mode?: "retry" | "refresh"
  ): AnalysisStoreResult
  recover(id: string, url: string, challenge: Parameters<AnalysisSession["analyze"]>[2]): Promise<void>
  remove(itemId: string): boolean
  activate(): void
  dispose(): void
}

export const normalizeUrl = (value: string): string | undefined => {
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined
    return parsed.href
  } catch {
    return undefined
  }
}

export type AnalysisEvent =
  | { type: "add"; item: AnalysisItem }
  | { type: "remove" | "retry"; id: string }
  | { type: "success"; id: string; analysis: AnalysisResult }
  | { type: "failure"; id: string; message: string; timing?: Pick<AnalysisItem, "timings" | "failedStep"> }
  | { type: "progress"; id: string; progress: AnalysisProgress }
export function transitionAnalysis(state: AnalysisStoreSnapshot, event: AnalysisEvent): AnalysisStoreSnapshot {
  if (event.type === "add") {
    if (
      state.activeItemId ||
      event.item.status !== "analyzing" ||
      state.items.some((item) => item.id === event.item.id)
    ) {
      return state
    }
    return { activeItemId: event.item.id, items: [...state.items, event.item] }
  }
  const items = state.items.flatMap((item): Array<AnalysisItem> => {
    if (item.id !== event.id) return [item]
    if (event.type === "remove") return []
    const base = { id: item.id, url: item.url }
    if (event.type === "retry" && item.status === "error" && !state.activeItemId) {
      return [{ ...base, status: "analyzing" }]
    }
    if (item.status !== "analyzing") return [item]
    switch (event.type) {
      case "success":
        return [{ ...base, status: "done", analysis: event.analysis }]
      case "failure":
        return [{ ...base, status: "error", message: event.message, ...event.timing }]
      case "progress":
        return [{ ...item, progress: event.progress }]
      case "retry":
        break
    }
    return [item]
  })
  return { items, activeItemId: items.find((item) => item.status === "analyzing")?.id ?? null }
}

export function createAnalysisStore(
  session: AnalysisSession,
  createId: () => string = () => crypto.randomUUID(),
  items: ReadonlyArray<AnalysisItem> = [],
  runner?: (job: ReportJob) => Promise<void>
): AnalysisStore {
  let snapshot: AnalysisStoreSnapshot = {
    items,
    activeItemId: items.find((item) => item.status === "analyzing")?.id ?? null,
  }
  const listeners = new Set<() => void>()
  type Challenge = Parameters<AnalysisSession["analyze"]>[2]
  let unsubscribe: (() => void) | undefined
  let generation = 0
  let controller: AbortController | undefined
  let mode: ReportJob["mode"] = "new"
  let requestChallenge: Challenge
  function dispatch(event: AnalysisEvent) {
    snapshot = transitionAnalysis(snapshot, event)
    for (const listener of listeners) listener()
  }
  async function run(id: string, url: string, token?: string, kind: ReportJob["mode"] = "new") {
    mode = kind
    const attempt = ++generation
    controller = new AbortController()
    try {
      if (runner) {
        await runner({
          id,
          url,
          mode: kind,
          signal: controller.signal,
          failureTiming: () => {
            const state = session.getSnapshot()
            if (state.phase !== "failed") return
            const { timings, failedStep, filename } = state
            return { timings, failedStep, ...(filename ? { filename } : null) }
          },
          analyze: () => session.analyze(url, token, requestChallenge),
        })
        if (attempt === generation) dispatch({ type: "remove", id })
        return
      }
      const analysis = await session.analyze(url, token, requestChallenge)
      if (attempt === generation) dispatch({ type: "success", id, analysis })
    } catch (error) {
      if (attempt === generation) {
        const state = session.getSnapshot()
        const timing =
          state.phase === "failed" && state.url === url
            ? { timings: state.timings, failedStep: state.failedStep }
            : undefined
        dispatch({
          type: "failure",
          id,
          timing,
          message: error instanceof Error ? error.message : MEDIAPEEK_PROBLEM_MESSAGE,
        })
      }
    }
  }
  const busy = {
    kind: "error",
    message: "MediaPeek is still analyzing another link. Wait for it to finish, then try again.",
  } as const
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    add(raw, token, challenge) {
      const url = raw.trim()
      const canonical = normalizeUrl(url)
      if (!canonical || /[\r\n]/u.test(url)) {
        return { kind: "error", message: "This isn’t a valid link. Enter a full link, starting with https://." }
      }
      const duplicate = snapshot.items.find((item) => normalizeUrl(item.url) === canonical)
      if (duplicate) return { kind: "duplicate", url, itemId: duplicate.id }
      if (snapshot.activeItemId) return busy
      const id = createId()
      requestChallenge = challenge
      dispatch({ type: "add", item: { id, url, status: "analyzing" } })
      if (snapshot.activeItemId === id) void run(id, url, token)
      return { kind: "started", itemId: id, url }
    },
    retry(id, token, challenge, storedUrl, mode = "retry") {
      if (snapshot.activeItemId) return busy
      const item = snapshot.items.find((entry) => entry.id === id)
      if (!item && storedUrl && normalizeUrl(storedUrl)) {
        requestChallenge = challenge
        dispatch({ type: "add", item: { id, url: storedUrl, status: "analyzing" } })
        void run(id, storedUrl, token, mode)
        return { kind: "started", itemId: id, url: storedUrl }
      }
      if (item?.status !== "error") {
        return { kind: "error", message: "This analysis can’t be retried. Enter the link again." }
      }
      requestChallenge = challenge
      dispatch({ type: "retry", id })
      if (snapshot.activeItemId === id) void run(id, item.url, token, "retry")
      return { kind: "started", itemId: id, url: item.url }
    },
    async recover(id, url, challenge) {
      if (
        !runner ||
        !unsubscribe ||
        snapshot.activeItemId ||
        snapshot.items.some((item) => item.id === id) ||
        !normalizeUrl(url)
      ) {
        return
      }
      requestChallenge = challenge
      dispatch({ type: "add", item: { id, url, status: "analyzing" } })
      if (snapshot.activeItemId === id) await run(id, url, undefined, "recover")
    },
    remove(id) {
      if (!snapshot.items.some((item) => item.id === id)) return false
      if (snapshot.activeItemId === id) {
        generation++
        controller?.abort()
        session.cancel()
      }
      dispatch({ type: "remove", id })
      return true
    },
    activate() {
      if (unsubscribe) return
      unsubscribe = session.subscribe(() => {
        const id = snapshot.activeItemId
        const state = session.getSnapshot()
        if (id && state.phase === "analyzing" && state.progress) {
          dispatch({ type: "progress", id, progress: state.progress })
        }
      })
      const active = snapshot.items.find((item) => item.status === "analyzing")
      if (active) void run(active.id, active.url, undefined, mode)
    },
    dispose() {
      generation++
      controller?.abort()
      unsubscribe?.()
      unsubscribe = undefined
      session.cancel()
    },
  }
}
