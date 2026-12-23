import { Link } from "@tanstack/react-router"

import { SettingsDialog } from "~/features/settings/settings-dialog"

function Brand() {
  return (
    <div className="flex min-w-0 items-center gap-2 text-2xl sm:gap-3 sm:text-3xl">
      <div className="brand-icon shrink-0">
        <img src="/badges/icon-light.webp" alt="" className="hidden h-full w-full object-contain dark:block" />
        <img src="/badges/icon-dark.webp" alt="" className="h-full w-full object-contain dark:hidden" />
      </div>
      <p className="truncate font-medium tracking-tight">MediaPeek</p>
    </div>
  )
}

export function Header({ brandOnly = false, reload = false }: { brandOnly?: boolean; reload?: boolean }) {
  return (
    <header className={brandOnly ? "site-header pt-3 sm:pt-5" : "site-header"}>
      <div className="flex h-14 page-width items-center justify-between gap-4 sm:h-16">
        <Link
          to="/"
          reloadDocument={reload}
          aria-label="MediaPeek home"
          className="flex min-w-0 items-center rounded-lg only:mx-auto no-underline outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Brand />
        </Link>
        {!brandOnly && <SettingsDialog />}
      </div>
    </header>
  )
}
