import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react"
import type { ReactNode } from "react"

export type Theme = "dark" | "light" | "system"

interface ThemeProviderProps {
  readonly children: ReactNode
  readonly defaultTheme?: Theme
  readonly storageKey?: string
}

interface ThemeProviderState {
  readonly theme: Theme
  readonly setTheme: (theme: Theme) => void
}

const ThemeProviderContext = createContext<ThemeProviderState | undefined>(
  undefined
)

const readStoredTheme = (storageKey: string, defaultTheme: Theme) => {
  let stored
  try {
    stored = localStorage.getItem(storageKey)
  } catch {
    return defaultTheme
  }

  return stored === "light" || stored === "dark" || stored === "system"
    ? stored
    : defaultTheme
}

const applyTheme = (theme: Theme) => {
  const root = document.documentElement
  root.classList.remove("light", "dark")

  let resolved = theme

  if (theme === "system") {
    resolved = window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light"
  }

  root.classList.add(resolved)
  root.style.colorScheme = resolved
}

export const ThemeProvider = ({
  children,
  defaultTheme = "system",
  storageKey = "theme",
}: ThemeProviderProps) => {
  const [theme, update] = useState(() =>
    readStoredTheme(storageKey, defaultTheme)
  )
  const setTheme = useCallback(
    (next: Theme) => {
      update(next)
      try {
        localStorage.setItem(storageKey, next)
      } catch {
        /* Keep the selection in memory in restricted contexts. */
      }
    },
    [storageKey]
  )
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === null || event.key === storageKey) {
        update(readStoredTheme(storageKey, defaultTheme))
      }
    }
    window.addEventListener("storage", sync)
    return () => window.removeEventListener("storage", sync)
  }, [storageKey, defaultTheme])
  useEffect(() => {
    applyTheme(theme)

    if (theme !== "system") {
      return undefined
    }

    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = () => applyTheme("system")
    media.addEventListener("change", onChange)

    return () => media.removeEventListener("change", onChange)
  }, [theme])

  const value = useMemo(() => ({ theme, setTheme }), [setTheme, theme])

  return <ThemeProviderContext value={value}>{children}</ThemeProviderContext>
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext)

  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider")
  }

  return context
}
