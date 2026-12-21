import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { Icon } from "~/components/ui/icon"
import { Separator } from "~/components/ui/separator"

export function ReportHeader({
  title,
  archiveName,
  showBack,
  children,
}: {
  title: string
  archiveName?: string
  showBack?: boolean
  children?: ReactNode
}) {
  return (
    <div className="bg-background supports-backdrop-filter:bg-background/90 backdrop-blur-xl sticky top-0 z-50 flex flex-col gap-2 pt-2">
      <ReportHeading showBack={showBack} title={title} archiveName={archiveName}>
        {children}
      </ReportHeading>
      <Separator />
    </div>
  )
}
export function ReportHeading({
  title,
  archiveName,
  showBack,
  children,
  as: Heading = "h1",
}: {
  title: ReactNode
  archiveName?: string
  showBack?: boolean
  children?: ReactNode
  as?: "h1" | "h3"
}) {
  return (
    <div className="relative flex flex-col items-start lg:has-[[data-media-actions]]:pe-12">
      <div className="flex w-full flex-col gap-1">
        {archiveName && (
          <div className="text-muted-foreground font-mono text-xs font-medium wrap-anywhere uppercase opacity-80 select-all">
            {archiveName}
          </div>
        )}
        {showBack && (
          <Link
            to="/app"
            aria-label="Back to Recent"
            className="absolute inset-y-0 end-full my-auto hidden size-10 place-items-center rounded-lg focus-visible:ring-2 focus-visible:ring-ring lg:grid xl:me-1"
          >
            <Icon icon={ArrowLeft01Icon} className="size-6" />
          </Link>
        )}
        <Heading className="text-lg font-medium wrap-anywhere sm:text-xl md:text-2xl">{title}</Heading>
      </div>
      {children}
    </div>
  )
}
