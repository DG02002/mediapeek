import type {
  AnalysisProgress,
  AnalysisResult,
  AnalysisSession,
  AnalysisSessionSnapshot,
} from "./analysis-session"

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
  | { readonly kind: "queued"; readonly itemId: string; readonly url: string }
  | {
      readonly kind: "done"
      readonly itemId: string
      readonly analysis: AnalysisResult
    }
  | {
      readonly kind: "duplicate"
      readonly itemId: string
      readonly url: string
    }
  | { readonly kind: "error"; readonly url?: string; readonly message: string }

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

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return undefined
    }

    return parsed.href
  } catch {
    return undefined
  }
}

const errorMessage = (error: Error) => error.message
const noop = () => {}

const clearTurnstileAuthorization = (
  itemId: string,
  turnstileTokens: Map<string, string>,
  turnstileTokenRequests: Map<string, () => Promise<string | null>>
) => {
  turnstileTokens.delete(itemId)
  turnstileTokenRequests.delete(itemId)
}

interface PreparedQueueEntry {
  readonly item?: AnalysisQueueItem
  readonly result: AnalysisQueueResult
}

const prepareQueueEntry = (
  url: string,
  items: ReadonlyArray<AnalysisQueueItem>,
  createId: () => string
): PreparedQueueEntry => {
  const normalizedUrl = normalizeUrl(url)

  if (!normalizedUrl) {
    return {
      result: { kind: "error", url, message: "Enter a valid media URL." },
    }
  }

  const existingItem = items.find(
    (item) => normalizeUrl(item.url) === normalizedUrl
  )

  if (existingItem) {
    return {
      result: { kind: "duplicate", itemId: existingItem.id, url },
    }
  }

  const itemId = createId()
  const item: AnalysisQueueItem = { id: itemId, url, status: "queued" }

  return {
    item,
    result: { kind: "queued", itemId, url },
  }
}

export type QueueEvent =
  | { type: "add"; item: AnalysisQueueItem }
  | { type: "remove" | "start" | "retry" | "cancel"; id: string }
  | { type: "success"; id: string; analysis: AnalysisResult }
  | { type: "failure"; id: string; message: string }
  | { type: "progress"; id: string; progress: AnalysisProgress }

export function transitionQueue(
  state: AnalysisQueueSnapshot,
  event: QueueEvent
): AnalysisQueueSnapshot {
  if (event.type === "add") {
    if (
      event.item.status !== "queued" ||
      state.items.some((item) => item.id === event.item.id)
    ) {
      return state
    }
    return { ...state, items: [...state.items, event.item] }
  }
  const items = state.items.flatMap((item): Array<AnalysisQueueItem> => {
    if (item.id !== event.id) {
      return [item]
    }
    if (event.type === "remove") {
      return []
    }
    const queued: AnalysisQueueItem = {
      id: item.id,
      url: item.url,
      status: "queued",
    }
    if (event.type === "retry" && item.status === "error") {
      return [queued]
    }
    if (
      event.type === "start" &&
      item.status === "queued" &&
      !state.activeItemId
    ) {
      return [{ ...queued, status: "analyzing" }]
    }
    if (item.status !== "analyzing") {
      return [item]
    }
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
  return {
    items,
    activeItemId: items.find((item) => item.status === "analyzing")?.id ?? null,
  }
}

export const createAnalysisQueue = (
  session: AnalysisSession,
  createId: () => string = () => crypto.randomUUID()
): AnalysisQueue => {
  let snapshot: AnalysisQueueSnapshot = { items: [], activeItemId: null }
  let isProcessing = false
  let isDisposed = false
  let isConnected = false
  const listeners = new Set<() => void>()
  const canceledItems = new Set<string>()
  const turnstileTokens = new Map<string, string>()
  const turnstileTokenRequests = new Map<string, () => Promise<string | null>>()

  const storeTurnstileAuthorization = (input: {
    readonly itemId: string
    readonly turnstileToken?: string
    readonly requestTurnstileToken?: () => Promise<string | null>
    readonly assignToken: boolean
  }) => {
    if (input.assignToken && input.turnstileToken) {
      turnstileTokens.set(input.itemId, input.turnstileToken)
    }

    if (input.requestTurnstileToken) {
      turnstileTokenRequests.set(input.itemId, input.requestTurnstileToken)
    }

    return input.assignToken && Boolean(input.turnstileToken)
  }

  const publish = (next: AnalysisQueueSnapshot) => {
    if (isDisposed) {
      return
    }

    snapshot = next

    for (const listener of listeners) {
      listener()
    }
  }

  const dispatch = (event: QueueEvent) =>
    publish(transitionQueue(snapshot, event))
  const handleSessionChange = () => {
    const { activeItemId } = snapshot

    if (!activeItemId) {
      return
    }

    const sessionSnapshot: AnalysisSessionSnapshot = session.getSnapshot()

    if (sessionSnapshot.phase === "analyzing" && sessionSnapshot.progress) {
      dispatch({
        type: "progress",
        id: activeItemId,
        progress: sessionSnapshot.progress,
      })
    }
  }

  let unsubscribeSession = noop

  const runNext = async (): Promise<AnalysisQueueResult | undefined> => {
    const item = snapshot.items.find(
      (candidate) => candidate.status === "queued"
    )

    if (!item || isDisposed) {
      return undefined
    }

    dispatch({ type: "start", id: item.id })
    try {
      const analysis = await session.analyze(
        item.url,
        turnstileTokens.get(item.id),
        turnstileTokenRequests.get(item.id)
      )

      clearTurnstileAuthorization(
        item.id,
        turnstileTokens,
        turnstileTokenRequests
      )

      if (canceledItems.delete(item.id)) {
        return undefined
      }

      dispatch({ type: "success", id: item.id, analysis })
      return { kind: "done", itemId: item.id, analysis }
    } catch (error) {
      clearTurnstileAuthorization(
        item.id,
        turnstileTokens,
        turnstileTokenRequests
      )

      if (canceledItems.delete(item.id)) {
        return undefined
      }

      const failure =
        error instanceof Error ? error : new Error("Analysis failed.")

      const message = errorMessage(failure)
      dispatch({ type: "failure", id: item.id, message })
      return { kind: "error", url: item.url, message }
    }
  }

  const connected = () => !isDisposed
  const processQueue = async () => {
    if (isProcessing || isDisposed) {
      return
    }
    isProcessing = true
    try {
      while (
        connected() &&
        snapshot.items.some((item) => item.status === "queued")
      ) {
        await runNext()
      }
    } finally {
      isProcessing = false
    }
  }

  const add = (
    rawUrls: string,
    turnstileToken?: string,
    requestTurnstileToken?: () => Promise<string | null>
  ) => {
    const urls = rawUrls
      .split(/\r?\n/u)
      .map((url) => url.trim())
      .filter(Boolean)

    if (urls.length === 0) {
      const emptyInput: AnalysisQueueResult = {
        kind: "error",
        message: "Enter a media URL.",
      }

      return [emptyInput]
    }

    let pending = snapshot
    const results: Array<AnalysisQueueResult> = []
    let tokenAssigned = false

    for (const url of urls) {
      const entry = prepareQueueEntry(url, pending.items, createId)
      results.push(entry.result)

      if (!entry.item) {
        continue
      }

      pending = transitionQueue(pending, { type: "add", item: entry.item })

      tokenAssigned =
        storeTurnstileAuthorization({
          itemId: entry.item.id,
          turnstileToken,
          requestTurnstileToken,
          assignToken: !tokenAssigned,
        }) || tokenAssigned
    }

    if (pending !== snapshot) {
      publish(pending)
      void processQueue()
    }

    return results
  }

  const retry = (
    itemId: string,
    turnstileToken?: string,
    requestTurnstileToken?: () => Promise<string | null>
  ) => {
    const item = snapshot.items.find((candidate) => candidate.id === itemId)

    if (!item || item.status !== "error") {
      const unavailable: AnalysisQueueResult = {
        kind: "error",
        message: "This analysis cannot be retried.",
      }

      return unavailable
    }

    if (turnstileToken) {
      turnstileTokens.set(itemId, turnstileToken)
    }

    if (requestTurnstileToken) {
      turnstileTokenRequests.set(itemId, requestTurnstileToken)
    }

    dispatch({ type: "retry", id: itemId })
    void processQueue()

    const queuedResult: AnalysisQueueResult = {
      kind: "queued",
      itemId,
      url: item.url,
    }

    return queuedResult
  }

  const remove = (itemId: string) => {
    const item = snapshot.items.find((candidate) => candidate.id === itemId)

    if (!item) {
      return false
    }

    const isActive = snapshot.activeItemId === itemId
    turnstileTokens.delete(itemId)
    turnstileTokenRequests.delete(itemId)

    if (isActive) {
      canceledItems.add(itemId)
      session.cancel()
    }

    dispatch({ type: "remove", id: itemId })
    return true
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener)

      return () => listeners.delete(listener)
    },
    add,
    retry,
    remove,
    activate() {
      if (isConnected) {
        return
      }

      isDisposed = false
      isConnected = true
      unsubscribeSession = session.subscribe(handleSessionChange)
      void processQueue()
    },
    dispose() {
      if (snapshot.activeItemId) {
        const active = snapshot.activeItemId
        canceledItems.add(active)
        dispatch({ type: "cancel", id: active })
      }
      isDisposed = true
      isConnected = false
      unsubscribeSession()
      unsubscribeSession = noop

      session.cancel()

      turnstileTokens.clear()
      turnstileTokenRequests.clear()
    },
  }
}
