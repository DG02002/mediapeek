import { Link } from "@tanstack/react-router"

import { SettingsDialog } from "~/features/settings/settings-dialog"
import { cn } from "~/lib/utils"

export function Brand() {
  return (
    <>
      <div className="relative h-10 w-10 shrink-0">
        <img src="/badges/icon-light.webp" alt="" className="hidden h-full w-full object-contain dark:block" />
        <img src="/badges/icon-dark.webp" alt="" className="h-full w-full object-contain dark:hidden" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-base sm:text-lg font-medium tracking-tight">MediaPeek</p>
      </div>
    </>
  )
}

interface HeaderProps {
  className?: string
  sticky?: boolean
}

export function Header({ className, sticky = true }: HeaderProps) {
  return (
    <header
      className={cn(
        "bg-background supports-backdrop-filter:bg-background/90 backdrop-blur-xl z-50 border-b",
        sticky && "sticky top-0",
        className
      )}
    >
      <div className="flex h-14 page-width items-center gap-2 sm:gap-3 md:h-16">
        <Link to="/" className="flex min-w-0 items-center gap-2 sm:gap-3 no-underline">
          <Brand />
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <SettingsDialog />
        </div>
      </div>
    </header>
  )
}
