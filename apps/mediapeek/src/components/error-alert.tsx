import { AlertCircleIcon } from "@hugeicons/core-free-icons"
import type { ReactNode } from "react"

import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Icon } from "~/components/ui/icon"

export function ErrorAlert({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <Alert id={id} variant="error">
      <Icon icon={AlertCircleIcon} />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  )
}
