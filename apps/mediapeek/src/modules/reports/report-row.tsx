import { Delete02Icon, File01Icon, GitMergeIcon, MoreVerticalIcon } from "@hugeicons/core-free-icons"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Icon } from "~/components/ui/icon"
import { Menu, MenuTrigger, MenuPopup, MenuItem } from "~/components/ui/menu"

import type { StoredReport } from "./report-storage"

interface ReportRowProps {
  report: StoredReport
  onRetry: () => void
  onCompare: () => void
  onDelete: () => void
}

export function RecentRow({
  id,
  title,
  detail,
  children,
}: {
  id: string
  title: string
  detail: ReactNode
  children: ReactNode
}) {
  return (
    <li className="flex items-center gap-3 py-3">
      <Icon icon={File01Icon} className="size-5 shrink-0" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <Link
          to="/app/item/$itemId"
          params={{ itemId: id }}
          className="block w-fit max-w-full truncate text-sm underline-offset-2 hover:underline focus-visible:outline-ring"
        >
          {title}
        </Link>
        <div className="truncate text-xs text-muted-foreground">{detail}</div>
      </div>
      {children}
    </li>
  )
}

export function ReportRow({ report, onCompare, onDelete, onRetry }: ReportRowProps) {
  return (
    <RecentRow
      id={report.id}
      title={report.filename}
      detail={
        report.status !== "done" ? (
          <span className="flex items-center gap-2">
            <Badge variant={report.status === "error" ? "error" : "warning"}>
              {report.status === "error" ? "Failed" : "Interrupted"}
            </Badge>
            <span className="truncate">{report.failure}</span>
          </span>
        ) : (
          report.sourceUrl
        )
      }
    >
      {report.status !== "done" && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          {report.status === "error" ? "Retry" : "Resume"}
        </Button>
      )}
      <Menu>
        <MenuTrigger render={<Button variant="ghost" size="icon" aria-label={"Actions for " + report.filename} />}>
          <Icon icon={MoreVerticalIcon} />
        </MenuTrigger>
        <MenuPopup align="end">
          {report.status === "done" && (
            <MenuItem onClick={onCompare}>
              <Icon icon={GitMergeIcon} />
              Compare
            </MenuItem>
          )}
          <MenuItem variant="destructive" onClick={onDelete}>
            <Icon icon={Delete02Icon} />
            Delete
          </MenuItem>
        </MenuPopup>
      </Menu>
    </RecentRow>
  )
}
