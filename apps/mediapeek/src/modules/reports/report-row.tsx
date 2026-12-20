import { Delete02Icon, File01Icon, GitMergeIcon, MoreVerticalIcon } from "@hugeicons/core-free-icons"
import { useState } from "react"

import { Button, Modal } from "~/components/controls"
import { Icon } from "~/components/ui/icon"
import { cn } from "~/lib/utils"

import type { StoredReport } from "./report-storage"

interface ReportRowProps {
  report: StoredReport
  onOpen: () => void
  onCompare: () => void
  onDelete: () => void
}

export function ReportRow({ report, onOpen, onCompare, onDelete }: ReportRowProps) {
  const [open, setOpen] = useState(false)
  return (
    <li className="flex w-full items-stretch transition-colors hover:bg-muted">
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "flex min-h-24 min-w-0 flex-1 items-center gap-3 px-4 py-6 text-left focus-inset",
          "active:bg-muted/70"
        )}
      >
        <span className="flex size-10 shrink-0 items-center justify-center text-foreground md:size-14">
          <Icon icon={File01Icon} size={24} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="block truncate text-sm font-medium md:text-lg">{report.filename}</span>
          <span className="block min-w-0 truncate text-xs text-muted-foreground">{report.sourceUrl}</span>
        </span>
      </button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={"Actions for " + report.filename}
        className="my-auto me-2 shrink-0"
        onClick={() => setOpen(true)}
      >
        <Icon icon={MoreVerticalIcon} size={18} />
      </Button>
      <Modal open={open} onOpenChange={setOpen} title={report.filename}>
        <Button
          variant="outline"
          onClick={() => {
            setOpen(false)
            onCompare()
          }}
        >
          <Icon icon={GitMergeIcon} size={16} />
          Compare
        </Button>
        <Button
          variant="destructive"
          onClick={() => {
            setOpen(false)
            onDelete()
          }}
        >
          <Icon icon={Delete02Icon} size={16} />
          Delete
        </Button>
      </Modal>
    </li>
  )
}
