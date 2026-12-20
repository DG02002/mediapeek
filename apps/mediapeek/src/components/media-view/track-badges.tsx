import { memo } from "react"

import { Badge } from "~/components/ui/badge"
import { cn } from "~/lib/utils"

interface TrackBadgesProps {
  isDefault: boolean
  isForced: boolean
  className?: string
}

export const TrackBadges = memo(function TrackBadges({
  isDefault,
  isForced,
  className,
}: TrackBadgesProps) {
  return (
    <>
      {isDefault && <Badge className={cn("       ", className)}>Default</Badge>}
      {isForced && <Badge className={cn("       ", className)}>Forced</Badge>}
    </>
  )
})
