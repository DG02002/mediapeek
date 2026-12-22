import type { ReactNode } from "react"

export function TrackPanel({
  number,
  compact = false,
  children,
}: {
  compact?: boolean
  number?: string
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-baseline gap-2 rounded-xl bg-muted inset-ring inset-ring-border dark:bg-muted/40 dark:inset-ring-0 p-4">
      {number && (
        <span
          className={`shrink-0 tabular-nums font-medium text-muted-foreground ${compact ? "w-(--track-number-width) text-xs" : "text-base"}`}
        >
          {number}
        </span>
      )}
      {children}
    </div>
  )
}
