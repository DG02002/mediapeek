import { MoreHorizontalIcon } from "@hugeicons/core-free-icons"
import { extractFilenameFromUrl } from "@mediapeek/shared/filename"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { ActionIcon } from "~/components/action-icon"
import { CopySourceLinkItem, OptionsMenu } from "~/components/media-view/options-menu"
import { Badge } from "~/components/ui/badge"
import { ContextMenu, ContextMenuPopup, ContextMenuTrigger } from "~/components/ui/context-menu"
import { Menu, MenuTrigger, MenuPopup, MenuItem } from "~/components/ui/menu"
import { Spinner } from "~/components/ui/spinner"

import type { StoredReport } from "./report-storage"
import type { StoredSession } from "./stored-session"
import { useStoredSession } from "./use-stored-session"

interface ReportRowProps {
  report: StoredReport
  onRerun: () => void
  onCompare: (() => void) | undefined
  onDelete: () => void
  requestTurnstileToken?: () => Promise<string | null>
}

export function RecentRow({
  id,
  title: filename,
  status,
  progress,
  sourceUrl,
  outputs,
  session,
  requestTurnstileToken,
  children,
}: {
  id: string
  title?: string
  sourceUrl: string
  outputs?: StoredReport["outputs"]
  status: StoredReport["status"]
  progress?: string
  session?: StoredSession
  requestTurnstileToken?: () => Promise<string | null>
  children: ReactNode
}) {
  const name = filename || extractFilenameFromUrl(sourceUrl)
  const title = name === sourceUrl || !name ? "Untitled media" : name
  function renderRow(trigger: ReactNode, actions: ReactNode, actionStatus?: string) {
    return (
      <li className="not-first:before:mx-2 not-first:before:block not-first:before:h-px not-first:before:bg-foreground/15 md:not-first:before:mx-3">
        <ContextMenu>
          <ContextMenuTrigger>
            <div className="relative flex items-center transition-colors hover:bg-muted has-[a:focus-visible]:bg-muted">
              <div className="min-w-0 flex-1 px-2 py-4 md:px-3 md:py-2">
                <Link
                  to="/app/item/$itemId"
                  params={{ itemId: id }}
                  title={title}
                  className="active:bg-none block wrap-anywhere text-sm md:truncate after:absolute after:inset-0 focus-visible:outline-ring md:text-base"
                >
                  {title}
                </Link>
                {progress && <div className="mt-1 truncate text-xs text-muted-foreground">{progress}</div>}
              </div>
              <div role="status">
                {actionStatus && (
                  <Badge variant="info">
                    <Spinner />
                    {actionStatus}
                  </Badge>
                )}
              </div>
              {status === "error" && <Badge variant="error">Failed</Badge>}
              {status === "analyzing" && (
                <Badge variant="info">
                  <Spinner />
                  Analyzing
                </Badge>
              )}
              {(status === "queued" || status === "interrupted") && <Badge variant="warning">Interrupted</Badge>}
              <div className="relative grid w-12 shrink-0 place-items-center py-1 max-md:self-start md:w-16">
                {trigger}
              </div>
            </div>
          </ContextMenuTrigger>
          <ContextMenuPopup aria-label="File actions">{actions}</ContextMenuPopup>
        </ContextMenu>
      </li>
    )
  }
  if (outputs) {
    return (
      <OptionsMenu
        renderRow={renderRow}
        reportId={id}
        stored={!session}
        data={outputs}
        filename={title}
        url={sourceUrl}
        session={session}
        requestTurnstileToken={requestTurnstileToken}
      >
        {children}
      </OptionsMenu>
    )
  }
  const actions = (
    <>
      <CopySourceLinkItem url={sourceUrl} />
      {children}
    </>
  )
  return renderRow(
    <Menu>
      <MenuTrigger
        data-action-trigger=""
        className="grid size-11 cursor-pointer place-items-center"
        aria-label={"Actions for " + title}
      >
        <ActionIcon icon={MoreHorizontalIcon} className="size-6" />
      </MenuTrigger>
      <MenuPopup align="end">{actions}</MenuPopup>
    </Menu>,
    actions
  )
}

export function ReportRow({ report, onCompare, onDelete, onRerun, requestTurnstileToken }: ReportRowProps) {
  const session = useStoredSession(report)
  return (
    <RecentRow
      id={report.id}
      title={report.filename}
      sourceUrl={report.sourceUrl}
      outputs={report.status === "done" ? report.outputs : undefined}
      status={report.status}
      session={session}
      requestTurnstileToken={requestTurnstileToken}
    >
      <MenuItem onClick={onRerun}>
        {report.status === "done" ? "Refresh" : report.status === "error" ? "Retry" : "Resume"}
      </MenuItem>
      {report.status === "done" && (
        <MenuItem disabled={!onCompare} onClick={onCompare}>
          <span>Compare{!onCompare && <span className="block text-xs">Needs two completed reports</span>}</span>
        </MenuItem>
      )}
      <MenuItem variant="destructive" onClick={onDelete}>
        Delete
      </MenuItem>
    </RecentRow>
  )
}
