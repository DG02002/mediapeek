import { Link } from "@tanstack/react-router"

import { Separator } from "~/components/ui/separator"

const CURRENT_YEAR = new Date().getFullYear()
const policyLinks = [
  { label: "Terms", to: "/terms" },
  { label: "Privacy", to: "/privacy" },
  { label: "Cookies", to: "/cookies" },
  { label: "Usage", to: "/usage" },
] as const
export function Footer() {
  return (
    <footer className="border-border/60 border-t">
      <div className="flex page-width flex-col gap-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:py-7">
        <p className="shrink-0 tracking-tight">MediaPeek © {CURRENT_YEAR}</p>
        <nav aria-label="Policies">
          <ul className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {policyLinks.map((link, index) => (
              <li key={link.to} className="inline-flex items-center gap-2">
                <Link
                  to={link.to}
                  className="rounded-sm underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {link.label}
                </Link>
                {index < policyLinks.length - 1 && <Separator orientation="vertical" />}
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  )
}
