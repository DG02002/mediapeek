import { Link } from "@tanstack/react-router"

const CURRENT_YEAR = new Date().getFullYear()

export function Footer({ copyrightOnly = false }: { copyrightOnly?: boolean }) {
  return (
    <footer className="page-width flex flex-wrap items-center justify-between gap-3 py-6 text-sm text-muted-foreground sm:py-7">
      <p className="only:mx-auto">MediaPeek © {CURRENT_YEAR}</p>
      {!copyrightOnly && (
        <Link
          to="/privacy"
          className="rounded-sm underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Privacy &amp; Terms
        </Link>
      )}
    </footer>
  )
}
