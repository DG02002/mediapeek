import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"

import { ReportEmptyHeader } from "~/components/media-view/report-empty-header"
import { buttonVariants } from "~/components/ui/button"
import { Empty, EmptyTitle, EmptyDescription, EmptyContent } from "~/components/ui/empty"
import { sampleIds } from "~/dev/sample-ids"
import { ReportCompare } from "~/modules/compare/report-compare"
import { validateCompareSearch } from "~/modules/compare/report-compare"
import { ReportStorageError } from "~/modules/reports/report-storage-error"
import { useStoredReports } from "~/modules/reports/use-stored-reports"

function AppComparePage() {
  const { item: itemIds } = Route.useSearch()
  const navigate = useNavigate()
  const reportsSnapshot = useStoredReports()
  const reports = reportsSnapshot.reports.filter((report) => report.status === "done")
  const baseReport = reports.find((report) => report.id === itemIds[0])
  if (reportsSnapshot.isLoading) return null
  if (reportsSnapshot.error) return <ReportStorageError message={reportsSnapshot.error} />
  if (!baseReport) {
    return (
      <Empty data-not-found={itemIds.length ? "" : undefined}>
        <ReportEmptyHeader>
          <EmptyTitle>{itemIds.length ? "Report not found" : "Choose a report to compare"}</EmptyTitle>
          <EmptyDescription>
            {itemIds.length
              ? "This report isn’t available in this browser. Go back and analyze the original media URL, then select Compare from the report menu."
              : "Select Compare from a saved report’s menu to start a comparison."}
          </EmptyDescription>
        </ReportEmptyHeader>
        <EmptyContent>
          <Link to="/app" className={buttonVariants({ variant: "outline" })}>
            Back
          </Link>
        </EmptyContent>
      </Empty>
    )
  }
  return <ReportCompare baseReport={baseReport} reports={reports} onClose={() => void navigate({ to: "/app" })} />
}

export const Route = createFileRoute("/app/compare")({
  validateSearch: (search) => {
    const parsed = validateCompareSearch(search)
    if (import.meta.env.DEV && import.meta.env.VITE_DEV_SEED === "1" && !parsed.item.length) {
      parsed.item = search.demo === "one" ? [sampleIds.master] : [sampleIds.master, sampleIds.alternate]
    }
    return parsed
  },
  head: () => ({ meta: [{ title: "Compare Media Reports - MediaPeek" }] }),
  component: AppComparePage,
})
