import { Badge } from "~/components/ui/badge"

interface TrackBadgesProps {
  compact?: boolean
  isDefault: boolean
  isForced: boolean
}

export function TrackBadges({ compact = false, isDefault, isForced }: TrackBadgesProps) {
  const labelSize = compact ? "text-sm" : "text-base"
  return (
    <>
      {isDefault && (
        <Badge variant="outline" size="lg">
          <span className={labelSize}>Default</span>
        </Badge>
      )}
      {isForced && (
        <Badge variant="outline" size="lg">
          <span className={labelSize}>Forced</span>
        </Badge>
      )}
    </>
  )
}
