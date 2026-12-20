import { memo } from "react"

import { cn } from "~/lib/utils"

interface TrackBadgesProps {
  isDefault: boolean
  isForced: boolean
  className?: string
}

export const TrackBadges = memo(function TrackBadges({ isDefault, isForced, className }: TrackBadgesProps) {
  return (
    <>
      {isDefault && <span className={cn("rounded-full border px-2 py-0.5 text-xs", className)}>Default</span>}
      {isForced && <span className={cn("rounded-full border px-2 py-0.5 text-xs", className)}>Forced</span>}
    </>
  )
})
