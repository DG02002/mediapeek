interface TrackTitleProps {
  number?: string
  title?: string
  className?: string
}

export function TrackTitle({ title, number, className }: TrackTitleProps) {
  if (number && title?.trim() === number) return null
  return (
    title && (
      <span key={title} className={className}>
        {title}
      </span>
    )
  )
}
