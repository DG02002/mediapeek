import { File01Icon, AlertCircleIcon } from "@hugeicons/core-free-icons"
import type { ReactNode } from "react"

import { EmptyHeader, EmptyMedia } from "~/components/ui/empty"
import { Icon } from "~/components/ui/icon"

export function ReportEmptyHeader({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <Icon icon={error ? AlertCircleIcon : File01Icon} />
      </EmptyMedia>
      {children}
    </EmptyHeader>
  )
}
