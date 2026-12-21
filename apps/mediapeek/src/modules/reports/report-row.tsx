import { Delete02Icon, File01Icon, GitMergeIcon, MoreVerticalIcon } from "@hugeicons/core-free-icons"

import { Button } from "~/components/ui/button"
import { Icon } from "~/components/ui/icon"
import { Menu, MenuTrigger, MenuPopup, MenuItem } from "~/components/ui/menu"

import type { StoredReport } from "./report-storage"

interface ReportRowProps {
  report: StoredReport
  onOpen: () => void
  onCompare: () => void
  onDelete: () => void
}

export function ReportRow({ report, onOpen, onCompare, onDelete }: ReportRowProps) {
  return (
    <li className="flex w-full items-center gap-2 py-2">
      <Button variant="ghost" type="button" onClick={onOpen} className="h-auto min-w-0 flex-1 justify-start text-left">
        <span className="flex size-10 shrink-0 items-center justify-center text-foreground md:size-14">
          <Icon icon={File01Icon} size={24} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="block truncate text-sm font-medium md:text-lg">{report.filename}</span>
          <span className="block min-w-0 truncate text-xs text-muted-foreground">{report.sourceUrl}</span>
        </span>
      </Button>
      <Menu>
        <MenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"

              aria-label={"Actions for " + report.filename}
            />
          }
        >
          <Icon icon={MoreVerticalIcon} size={18} />
        </MenuTrigger>
        <MenuPopup align="end">
          <MenuItem onClick={onCompare}>
            <Icon icon={GitMergeIcon} size={16} />
            Compare
          </MenuItem>
          <MenuItem variant="destructive" onClick={onDelete}>
            <Icon icon={Delete02Icon} size={16} />
            Delete
          </MenuItem>
        </MenuPopup>
      </Menu>
    </li>
  )
}
