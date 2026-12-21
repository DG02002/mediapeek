import type { ReactNode } from "react"

import { Separator } from "~/components/ui/separator"

export function ReportHeader({
  title,
  archiveName,
  children,
}: {
  title: string
  archiveName?: string
  children?: ReactNode
}) {
  return (
    <div className="bg-background supports-backdrop-filter:bg-background/90 backdrop-blur-xl sticky top-0 z-50 flex flex-col gap-4 pt-2">
      <ReportHeading title={title} archiveName={archiveName}>
        {children}
      </ReportHeading>
      <Separator />
    </div>
  )
}
export function ReportHeading({
  title,
  archiveName,
  children,
  as: Heading = "h1",
}: {
  title: ReactNode
  archiveName?: string
  children?: ReactNode
  as?: "h1" | "h3"
}) {
  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex w-full flex-col gap-1">
        {archiveName && (
          <div className="text-muted-foreground font-mono text-xs font-medium tracking-wider break-all uppercase opacity-80 select-all">
            {archiveName}
          </div>
        )}
        <Heading className="text-lg font-medium tracking-tight break-all md:text-2xl">{title}</Heading>
      </div>
      {children}
    </div>
  )
}
