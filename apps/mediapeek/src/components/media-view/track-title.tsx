import { memo } from "react"

interface TrackTitleProps {
  title?: string
  className?: string
}

export const TrackTitle = memo(function TrackTitle({
  title,
  className,
}: TrackTitleProps) {
  return (
    title && (
      <span key={title} className={className}>
        {title}
      </span>
    )
  )
})
