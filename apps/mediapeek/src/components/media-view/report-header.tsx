import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import type { ReactNode } from "react"

import { ActionIcon } from "~/components/action-icon"
import { Separator } from "~/components/ui/separator"
import { cn } from "~/lib/utils"

export function ReportHeader({
  title,
  pending,
  archiveName,
  sticky = true,
  showBack,
  children,
  as,
}: {
  title: string
  pending?: string
  archiveName?: string
  sticky?: boolean
  showBack?: boolean
  children?: ReactNode
  as?: "h1" | "h2"
}) {
  const [wasPending] = useState(pending !== undefined)
  return (
    <div
      data-report-header=""
      className={
        sticky
          ? "bg-background supports-backdrop-filter:bg-background/90 backdrop-blur-xl sticky top-0 z-50 flex flex-col gap-3 pt-2"
          : "flex flex-col gap-3 pt-2"
      }
    >
      <div className="flex flex-col gap-1">
        {archiveName && (
          <div className="text-muted-foreground text-xs font-medium wrap-anywhere uppercase opacity-80 select-all">
            {archiveName}
          </div>
        )}
        <ReportHeading
          as={as}
          showBack={showBack}
          title={
            <span
              key={pending ? "pending" : "title"}
              className={cn(
                "line-clamp-2",
                pending ? "shimmer shimmer-color-blue-500/60 w-fit" : "break-all",
                !pending && wasPending && "title-reveal"
              )}
              title={pending ? undefined : title}
            >
              {pending ?? title}
            </span>
          }
        >
          {children}
        </ReportHeading>
      </div>
      <Separator />
    </div>
  )
}
export function ReportHeading({
  title,
  showBack,
  children,
  as: Heading = "h1",
}: {
  title: ReactNode
  showBack?: boolean
  children?: ReactNode
  as?: "h1" | "h2" | "h3"
}) {
  return (
    <div className="group relative flex flex-col items-start gap-2 max-sm:has-[[data-media-actions]]:gap-1 lg:has-[[data-media-actions]]:pe-12">
      <div className="w-full max-lg:group-has-[[data-media-actions]]:pe-10">
        {showBack && (
          <Link
            to="/app"
            data-action-trigger=""
            aria-label="Back to Recent"
            className="absolute -top-1 end-full hidden size-10 place-items-center rounded-lg lg:grid xl:me-1"
          >
            <ActionIcon icon={ArrowLeft01Icon} className="size-6" />
          </Link>
        )}
        <Heading className="text-lg font-medium wrap-anywhere max-sm:group-has-[[data-media-actions]]:leading-6 sm:text-xl md:text-2xl">
          {title}
        </Heading>
      </div>
      {children}
    </div>
  )
}
