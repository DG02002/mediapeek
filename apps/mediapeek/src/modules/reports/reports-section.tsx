import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"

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
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Empty, EmptyTitle, EmptyDescription } from "~/components/ui/empty"
import { Spinner } from "~/components/ui/spinner"
import { seed } from "~/dev/runtime"
import type { AnalysisItem } from "~/modules/analysis/analysis-store"
import { useAnalysis } from "~/modules/analysis/use-analysis"
import { reportStorageStore } from "~/modules/reports/report-storage"
import type { StoredReport } from "~/modules/reports/report-storage"

import { RecentRow, ReportRow } from "./report-row"
import { ReportStorageError } from "./report-storage-error"
import { useStoredReports } from "./use-stored-reports"

const analysisItemStatus: Record<AnalysisItem["status"], string> = {
  analyzing: "Analyzing",
  done: "Analysis complete",
  error: "Analysis failed",
}

export function ReportsSection() {
  const navigate = useNavigate()
  const reportsSnapshot = useStoredReports({ recover: true })

  const { snapshot, analysisStore, requestTurnstileToken, cancel, remoteProgress } = useAnalysis()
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
  const hasItems = reports.length > 0 || items.length > 0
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
      toast.error(error instanceof Error ? error.message : "Unable to delete the report.")
    } finally {
      setIsDeleting(false)
    }
  }
  return (
    <section
      aria-labelledby={hasItems ? "recent-title" : undefined}
      aria-label={!hasItems ? "Recent reports" : undefined}
    >
      {hasItems && <SectionHeading id="recent-title" title="Recent" />}
      {message && <p role="status">{message}</p>}
      {reportsSnapshot.error ? (
        <ReportStorageError message={reportsSnapshot.error} />
      ) : (
        !hasItems &&
        !reportsSnapshot.isLoading && (
          <Empty>
            <ReportEmptyHeader>
              <EmptyTitle>No saved reports yet</EmptyTitle>
              <EmptyDescription>
                Paste a media URL above. Results and errors are saved automatically in this browser.
              </EmptyDescription>
            </ReportEmptyHeader>
          </Empty>
        )
      )}
      {hasItems && (
        <ol className="flex flex-col divide-y divide-border [&>li:first-child]:pt-0">
          {items.map((item) => {
            const active = item.status === "analyzing"
            return (
              <RecentRow
                key={item.id}
                id={item.id}
                title={item.url}
                detail={
                  <span className="flex items-center gap-2">
                    <Badge variant={({ analyzing: "info", done: "success", error: "error" } as const)[item.status]}>
                      {item.status === "analyzing" && <Spinner />}
                      {analysisItemStatus[item.status]}
                    </Badge>
                    <span className="truncate">{item.message ?? item.progress?.title}</span>
                  </span>
                }
              >
                {item.status === "error" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const result = analysisStore.retry(item.id, undefined, requestTurnstileToken)
                      if (result.kind === "error") toast.error(result.message)
                    }}
                  >
                    Retry
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (active) {
                      cancel(item.id)
                      toast.info("Analysis cancelled")
                    } else analysisStore.remove(item.id)
                  }}
                >
                  {active ? "Cancel" : "Remove"}
                </Button>
              </RecentRow>
            )
          })}
          {reports.map((report) => (
            <ReportRow
              key={report.id}
              report={report}
              onRetry={() => {
                const result = analysisStore.retry(report.id, undefined, requestTurnstileToken, report.sourceUrl)
                if (result.kind === "error") toast.error(result.message)
                else void navigate({ to: "/app/item/$itemId", params: { itemId: report.id } })
              }}
              onCompare={() => {
                void navigate({ to: "/app/compare", search: { item: [report.id] } })
              }}
              onDelete={() => setDeleteTarget(report)}
            />
          ))}
        </ol>
      )}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeleteTarget(null)
        }}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this report?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.filename} will be removed from this browser. This cannot be undone.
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
