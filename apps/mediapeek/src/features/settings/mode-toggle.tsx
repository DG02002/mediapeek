import { flushSync } from "react-dom"

import { useTheme } from "~/components/theme-provider"
import type { Theme } from "~/components/theme-provider"
import { cn } from "~/lib/utils"

export function ModeToggle() {
  const { theme, setTheme } = useTheme()
  const visibleTheme = theme

  const switchTheme = (newTheme: Theme) => {
    if (!("startViewTransition" in document)) {
      setTheme(newTheme)

      return
    }

    document.startViewTransition(() => {
      flushSync(() => {
        setTheme(newTheme)
      })
    })
  }

  return (
    <div className="border-input flex h-6 items-center rounded-lg border p-0.5 sm:h-7">
      <button
        type="button"
        aria-pressed={visibleTheme === "light"}
        onClick={() => {
          switchTheme("light")
        }}
        className={cn(
          "min-w-11 rounded-md px-1 py-0.5 text-xs font-medium transition-all sm:min-w-12 sm:px-2 sm:text-xs",
          visibleTheme === "light"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        Light
      </button>
      <button
        type="button"
        aria-pressed={visibleTheme === "dark"}
        onClick={() => {
          switchTheme("dark")
        }}
        className={cn(
          "min-w-11 rounded-md px-1 py-0.5 text-xs font-medium transition-all sm:min-w-12 sm:px-2 sm:text-xs",
          visibleTheme === "dark"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        Dark
      </button>
      <button
        type="button"
        aria-pressed={visibleTheme === "system"}
        onClick={() => {
          switchTheme("system")
        }}
        className={cn(
          "min-w-11 rounded-md px-1 py-0.5 text-xs font-medium transition-all sm:min-w-12 sm:px-2 sm:text-xs",
          visibleTheme === "system"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        Auto
      </button>
    </div>
  )
}
