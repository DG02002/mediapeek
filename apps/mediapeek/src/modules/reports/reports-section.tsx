import { useNavigate } from "@tanstack/react-router"
import { useEffect, useState } from "react"

import { ReportEmptyHeader } from "~/components/media-view/report-empty-header"
import { toast } from "~/components/notifications"
import { SectionHeading } from "~/components/section-heading"
import {
  AlertDialog,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogHeader,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogClose,
} from "~/components/ui/alert-dialog"
import { Button } from "~/components/ui/button"
import { Empty, EmptyTitle, EmptyDescription } from "~/components/ui/empty"
import { MenuItem } from "~/components/ui/menu"
import { seed } from "~/dev/runtime"
import type { AnalysisItem } from "~/modules/analysis/analysis-store"
import { useAnalysis } from "~/modules/analysis/use-analysis"
import { reportStorageStore } from "~/modules/reports/report-storage"
import type { StoredReport, StoredReportsSnapshot } from "~/modules/reports/report-storage"

import { groupHistory } from "./history-groups"
import { RecentRow, ReportRow } from "./report-row"
import { ReportStorageError } from "./report-storage-error"

export function ReportsSection({ reportsSnapshot }: { reportsSnapshot: StoredReportsSnapshot }) {
  const navigate = useNavigate()
  const { snapshot, analysisStore, requestTurnstileToken, cancel, remoteProgress } = useAnalysis()
  const canCompare = reportsSnapshot.reports.filter((report) => report.status === "done").length >= 2
  const history = new Map(reportsSnapshot.reports.map((row) => [row.id, row]))
  const recentItems = snapshot.items.filter((item) => !seed?.isPreviewItem(item.id))
  const activeIds = new Set(recentItems.map((item) => item.id))
  const saved = reportsSnapshot.reports.filter((report) => !activeIds.has(report.id))
  const reports = saved.filter((report) => report.status !== "analyzing")
  const items: Array<AnalysisItem> = [
    ...recentItems.toReversed(),
    ...saved
      .filter((report) => report.status === "analyzing")
      .map((report): AnalysisItem => ({
        id: report.id,
        url: report.sourceUrl,
        status: "analyzing",
        progress: remoteProgress.get(report.id),
      })),
  ]
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const midnight = new Date()
    midnight.setHours(24, 0, 0, 0)
    const timer = window.setTimeout(() => setNow(new Date()), midnight.getTime() - Date.now())
    return () => window.clearTimeout(timer)
  }, [now])
  const groups = groupHistory(
    [
      ...items.map((item) => ({ item, analyzedAt: history.get(item.id)?.analyzedAt })),
      ...reports.map((report) => ({ report, analyzedAt: report.analyzedAt })),
    ],
    now
  )
  const hasItems = groups.size > 0
  const [deleteTarget, setDeleteTarget] = useState<StoredReport | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return
    const report = deleteTarget
    setIsDeleting(true)
    try {
      await reportStorageStore.delete(report.id)
      setDeleteTarget(null)
      setMessage(`Deleted ${report.filename}.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn’t delete this item.")
    } finally {
      setIsDeleting(false)
    }
  }
  return (
    <section aria-label="Recent">
      {message && <p role="status">{message}</p>}
      {reportsSnapshot.error ? (
        <ReportStorageError message={reportsSnapshot.error} />
      ) : (
        !hasItems &&
        !reportsSnapshot.isLoading && (
          <Empty>
            <ReportEmptyHeader>
              <EmptyTitle>Nothing here yet</EmptyTitle>
              <EmptyDescription>
                Paste a media URL above to get started. Your history stays in this browser.
              </EmptyDescription>
            </ReportEmptyHeader>
          </Empty>
        )
      )}
      {hasItems && (
        <div className="flex flex-col gap-8">
          {Array.from(groups, ([label, rows]) => (
            <section key={label} aria-label={label}>
              <SectionHeading title={label} className="pb-2" />
              <ul className="-ms-2 divide-y divide-foreground/15 md:-ms-3">
                {rows.map((row) => {
                  if ("report" in row) {
                    const { report } = row
                    return (
                      <ReportRow
                        key={report.id}
                        report={report}
                        onRerun={() => {
                          const result = analysisStore.retry(
                            report.id,
                            undefined,
                            requestTurnstileToken,
                            report.sourceUrl,
                            report.status === "done" ? "refresh" : "retry"
                          )
                          if (result.kind === "error") toast.error(result.message)
                          else if (report.status !== "done") {
                            void navigate({ to: "/app/item/$itemId", params: { itemId: report.id } })
                          }
                        }}
                        onCompare={
                          canCompare
                            ? () => {
                                void navigate({ to: "/app/compare", search: { item: [report.id] } })
                              }
                            : undefined
                        }
                        onDelete={() => setDeleteTarget(report)}
                      />
                    )
                  }
                  const { item } = row
                  const savedItem = history.get(item.id)
                  const active = item.status === "analyzing"
                  return (
                    <RecentRow
                      key={item.id}
                      id={item.id}
                      title={savedItem?.filename}
                      sourceUrl={item.url}
                      outputs={item.analysis?.outputs}
                      status={item.status}
                      progress={active ? item.progress?.title : undefined}
                    >
                      {item.status === "error" && (
                        <MenuItem
                          onClick={() => {
                            const result = analysisStore.retry(item.id, undefined, requestTurnstileToken)
                            if (result.kind === "error") toast.error(result.message)
                          }}
                        >
                          Retry
                        </MenuItem>
                      )}
                      <MenuItem
                        onClick={() => {
                          if (active) {
                            cancel(item.id)
                            toast.info("Analysis cancelled")
                          } else analysisStore.remove(item.id)
                        }}
                      >
                        {active ? "Cancel" : "Remove"}
                      </MenuItem>
                    </RecentRow>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeleteTarget(null)
        }}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete from history?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.filename} will be removed from your history. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button disabled={isDeleting} variant="ghost" />}>Cancel</AlertDialogClose>
            <Button loading={isDeleting} variant="destructive" onClick={() => void handleDeleteConfirm()}>
              Delete
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </section>
  )
}
