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
    <div
      data-unnumbered={!number || undefined}
      className="flex min-w-0 items-baseline gap-2 rounded-xl bg-muted/40 p-4"
    >
      {number && (
        <span
          className={`w-4 text-right shrink-0 font-medium tabular-nums text-muted-foreground ${compact ? "text-xs" : "text-base"}`}
        >
          {number}
        </span>
      )}
      {children}
    </div>
  )
}
