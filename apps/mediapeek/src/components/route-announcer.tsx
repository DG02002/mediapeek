import { useMatches } from "@tanstack/react-router"

export function RouteAnnouncer() {
  const title = useMatches({
    select: (matches) => {
      const route = matches.at(-1)
      return (
        route?.meta?.find((entry) => entry && "title" in entry)?.title ??
        route?.pathname
      )
    },
  })
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
    >
      {title}
    </div>
  )
}
