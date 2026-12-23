import { Badge } from "~/components/ui/badge"

interface TrackBadgesProps {
  isDefault: boolean
  isForced: boolean
}

export function TrackBadges({ isDefault, isForced }: TrackBadgesProps) {
  return (
    <>
      {isDefault && <Badge variant="info">Default</Badge>}
      {isForced && <Badge variant="success">Forced</Badge>}
    </>
  )
}
