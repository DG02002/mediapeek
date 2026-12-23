import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { useEffect, useState } from "react"

import { Button } from "~/components/ui/button"
import { Icon } from "~/components/ui/icon"

export function CopyLinkButton({ copy }: { copy: () => Promise<boolean> }) {
  const [copies, setCopies] = useState(0)
  const copied = copies > 0
  useEffect(() => {
    if (!copies) return
    const timer = window.setTimeout(() => setCopies(0), 2000)
    return () => window.clearTimeout(timer)
  }, [copies])
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        aria-label="Copy link"
        title={copied ? "Copied" : "Copy link"}
        onClick={() => {
          void copy().then((done) => {
            if (done) setCopies((count) => count + 1)
          })
        }}
      >
        <span className="icon-swap">
          <Icon icon={Copy01Icon} className="size-5" data-shown={!copied} />
          <Icon icon={Tick02Icon} className="size-5" data-shown={copied} />
        </span>
      </Button>
      <span role="status" className="sr-only">
        {copied && "Link copied"}
      </span>
    </>
  )
}
