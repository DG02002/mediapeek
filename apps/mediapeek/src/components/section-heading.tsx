import type { ReactNode } from "react"

import { cn } from "~/lib/utils"

interface SectionHeadingProps {
  id?: string
  title: string
  className?: string
  children?: ReactNode
}

export function SectionHeading({ id, title, className, children }: SectionHeadingProps) {
  return (
    <div className={cn("flex items-center justify-between gap-2 pb-3 sm:pb-4 text-foreground", className)}>
      <h2 id={id} className="text-base font-medium sm:text-lg">
        {title}
      </h2>
      {children}
    </div>
  )
}
