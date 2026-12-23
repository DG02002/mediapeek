import { Link } from "@tanstack/react-router"

import { copyright } from "~/lib/copyright"

export function Footer({ copyrightOnly = false }: { copyrightOnly?: boolean }) {
  return (
    <footer
      className={`site-footer page-width flex flex-wrap items-center justify-between gap-3 pt-6 text-sm text-muted-foreground sm:pt-7 ${copyrightOnly ? "pb-6.5 sm:pb-9" : "pb-3.5 sm:pb-4"}`}
    >
      <p className="only:mx-auto">{copyright}</p>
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
