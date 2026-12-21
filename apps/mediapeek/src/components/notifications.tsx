import { toastManager } from "~/components/ui/toast"

type Options = { id?: string; description?: string; duration?: number }
function notify(type: "success" | "error" | "loading" | "info") {
  return (title: string, options?: Options) => {
    const content = {
      type,
      title,
      description: options?.description,
      timeout: type === "loading" ? 0 : (options?.duration ?? 5000),
    }
    if (options?.id) {
      toastManager.update(options.id, content)
      return options.id
    }
    return toastManager.add(content)
  }
}
export const toast = {
  info: notify("info"),
  success: notify("success"),
  error: notify("error"),
  loading: notify("loading"),
  dismiss: (id: string) => toastManager.close(id),
}
