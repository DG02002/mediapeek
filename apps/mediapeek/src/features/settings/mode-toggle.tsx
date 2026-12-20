import { useTheme } from "~/components/theme-provider"
import { startNativeViewTransition } from "~/lib/view-transition"

export function ModeToggle() {
  const { theme, setTheme } = useTheme()
  return (
    <div className="border-input flex h-6 items-center rounded-lg border p-0.5 sm:h-7">
      {(["light", "dark", "system"] as const).map((mode) => (
        <button
          type="button"
          key={mode}
          aria-pressed={mode === theme}
          onClick={() => startNativeViewTransition(() => setTheme(mode))}
          className="min-w-11 rounded-md px-1 py-0.5 text-xs font-medium capitalize text-muted-foreground hover:text-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground sm:min-w-12 sm:px-2"
        >
          {mode === "system" ? "Auto" : mode}
        </button>
      ))}
    </div>
  )
}
