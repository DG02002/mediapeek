import { Badge } from "~/components/ui/badge"

interface TrackBadgesProps {
  isDefault: boolean
  isForced: boolean
  className?: string
}

export function TrackBadges({ isDefault, isForced, className }: TrackBadgesProps) {
  return (
    <>
      {isDefault && (
        <Badge variant="outline" size="sm" className={className}>
          Default
        </Badge>
      )}
      {isForced && (
        <Badge variant="outline" size="sm" className={className}>
          Forced
        </Badge>
      )}
    </>
  )
}
