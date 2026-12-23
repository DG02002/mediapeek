import { InfoIcon } from "@hugeicons/core-free-icons"
import { useId, useState } from "react"

import { Button } from "~/components/ui/button"
import { Icon } from "~/components/ui/icon"
import { Tooltip, TooltipTrigger, TooltipPopup } from "~/components/ui/tooltip"

export function ArchiveEstimateTooltip({ metric }: { metric: "size" | "bitrate" }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const size = metric === "size"
  return (
    <Tooltip triggerId={id} open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        id={id}
        render={
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            className={size ? undefined : "-my-1 report-sm:-my-0.5"}
          />
        }
        delay={100}
        closeOnClick={false}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={size ? "About the estimated file size" : "About the estimated bitrate"}
      >
        <Icon icon={InfoIcon} />
      </TooltipTrigger>
      <TooltipPopup>
        <span className="block max-w-xs">
          {size
            ? "This is the estimated size of the media file inside the archive. MediaPeek couldn’t verify its exact size."
            : "The average bitrate may be inaccurate. It can depend on file size, which MediaPeek couldn’t verify."}
        </span>
      </TooltipPopup>
    </Tooltip>
  )
}
