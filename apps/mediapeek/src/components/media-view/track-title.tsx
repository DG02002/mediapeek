interface TrackTitleProps {
  title?: string
  className?: string
}

export function TrackTitle({ title, className }: TrackTitleProps) {
  return (
    title && (
      <span key={title} className={className}>
        {title}
      </span>
    )
  )
}
