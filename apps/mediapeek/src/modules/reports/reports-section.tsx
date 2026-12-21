import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"

import { toast } from "~/components/notifications"
import { Alert, AlertTitle, AlertDescription, AlertAction } from "~/components/ui/alert"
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
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { seed } from "~/dev/runtime"
import { reportStorageStore } from "~/modules/reports/report-storage"
import type { StoredReport } from "~/modules/reports/report-storage"

import { ReportRow } from "./report-row"
import { useStoredReports } from "./use-stored-reports"

export function ReportsSection() {
  const navigate = useNavigate()
  const reportsSnapshot = useStoredReports()
  const { reports } = reportsSnapshot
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
      aria-labelledby={reports.length > 0 ? "recent-title" : undefined}
      aria-label={reports.length === 0 ? "Recent reports" : undefined}
      className="space-y-4"
    >
      {reports.length > 0 && (
        <h2 id="recent-title" className="font-heading text-2xl font-bold">
          Recent
        </h2>
      )}
      {message && <p role="status">{message}</p>}
      {reportsSnapshot.error ? (
        <Alert variant="error">
          <AlertTitle>Unable to load saved reports</AlertTitle>
          <AlertDescription>{reportsSnapshot.error}</AlertDescription>
          <AlertAction>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void (seed?.retryStorage() ?? reportStorageStore.list())}
            >
              Retry
            </Button>
          </AlertAction>
        </Alert>
      ) : (
        reports.length === 0 &&
        (reportsSnapshot.isLoading ? (
          <div role="status" aria-label="Loading your reports" className="space-y-3">
            {[1, 2, 3].map((id) => (
              <Skeleton key={id} className="h-20" />
            ))}
          </div>
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>No saved reports yet</EmptyTitle>
              <EmptyDescription>Paste a media URL above to inspect and save reports in this browser.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ))
      )}
      {reports.length > 0 && (
        <ol className="flex flex-col divide-y divide-border/70">
          {reports.map((report) => (
            <ReportRow
              key={report.id}
              report={report}
              onOpen={() => void navigate({ to: "/app/item/$itemId", params: { itemId: report.id } })}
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
