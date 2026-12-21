import { InformationCircleIcon } from "@hugeicons/core-free-icons"

import { Icon } from "~/components/ui/icon"
import { Tooltip, TooltipTrigger, TooltipPopup } from "~/components/ui/tooltip"

export function ArchiveEstimateTooltip({ warning }: { warning?: string }) {
  if (!warning) return null
  return (
    <Tooltip>
      <TooltipTrigger aria-label="Archive size estimate">
        <Icon icon={InformationCircleIcon} size={16} />
      </TooltipTrigger>
      <TooltipPopup>{warning}</TooltipPopup>
    </Tooltip>
  )
}
