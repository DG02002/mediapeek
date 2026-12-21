import { AlertCircleIcon } from "@hugeicons/core-free-icons"
import type { ReactNode } from "react"

import { Alert, AlertAction, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Icon } from "~/components/ui/icon"

export function ErrorAlert({
  id,
  title,
  children,
  action,
}: {
  id?: string
  title: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <Alert id={id} variant="error">
      <Icon icon={AlertCircleIcon} />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{children}</AlertDescription>
      {action && <AlertAction>{action}</AlertAction>}
    </Alert>
  )
}
