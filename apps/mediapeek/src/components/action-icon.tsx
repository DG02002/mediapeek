import type { ComponentProps } from "react"

import { Icon } from "~/components/ui/icon"

export function ActionIcon({ inset, ...props }: ComponentProps<typeof Icon> & { inset?: boolean }) {
  return (
    <span className={inset ? "-mx-0.5 flex shrink-0 opacity-80" : "flex shrink-0 opacity-80"}>
      <Icon {...props} />
    </span>
  )
}
