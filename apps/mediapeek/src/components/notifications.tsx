import { useSyncExternalStore } from "react"

type Notice = { id: number; message: string; kind: "loading" | "success" | "error" }
const listeners = new Set<() => void>()
const timers = new Map<number, number>()
let items: Array<Notice> = []
let nextId = 0
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
function replace(id: number, notice?: Notice) {
  window.clearTimeout(timers.get(id))
  timers.delete(id)
  items = items.filter((item) => item.id !== id)
  if (notice) {
    items.push(notice)
  }
  for (const listener of listeners) {
    listener()
  }
}
function notify(kind: Notice["kind"]) {
  return (message: string, options?: { id?: number; description?: string; duration?: number }) => {
    const id = options?.id ?? ++nextId
    replace(id, { id, kind, message: options?.description ? message + ". " + options.description : message })
    if (kind !== "loading") {
      timers.set(
        id,
        window.setTimeout(() => replace(id), options?.duration ?? 5000)
      )
    }
    return id
  }
}
export const toast = {
  loading: notify("loading"),
  success: notify("success"),
  error: notify("error"),
  dismiss: replace,
}
export function Toaster() {
  const notices = useSyncExternalStore(subscribe, () => items)
  return (
    <aside className="notices" aria-live="polite">
      {notices.map((item) => (
        <button type="button" key={item.id} className={item.kind} onClick={() => replace(item.id)}>
          {item.message}
        </button>
      ))}
    </aside>
  )
}
