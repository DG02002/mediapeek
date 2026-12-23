import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"

import { ReportEmptyHeader } from "~/components/media-view/report-empty-header"
import { buttonVariants } from "~/components/ui/button"
import { Empty, EmptyTitle, EmptyDescription, EmptyContent } from "~/components/ui/empty"
import { sampleIds } from "~/dev/sample-ids"
import { useAnalysis } from "~/modules/analysis/use-analysis"
import { validateCompareSearch } from "~/modules/compare/compare-search"
import { ReportCompare } from "~/modules/compare/report-compare"
import { ReportStorageError } from "~/modules/reports/report-storage-error"
import { useStoredReports } from "~/modules/reports/use-stored-reports"

function AppComparePage() {
  const { item: itemIds } = Route.useSearch()
  const navigate = useNavigate()
  const reportsSnapshot = useStoredReports()
  const { requestTurnstileToken } = useAnalysis()
  const reports = reportsSnapshot.reports.filter((report) => report.status === "done")
  const baseReport = reports.find((report) => report.id === itemIds[0])
  if (reportsSnapshot.isLoading) return null
  if (reportsSnapshot.error) return <ReportStorageError fullScreen message={reportsSnapshot.error} />
  if (!baseReport) {
    return (
      <Empty data-full-screen={itemIds.length ? "" : undefined}>
        <ReportEmptyHeader>
          <EmptyTitle>{itemIds.length ? "Nothing found" : "Choose a file to compare"}</EmptyTitle>
          <EmptyDescription>
            {itemIds.length
              ? "This report isn’t in this browser’s history. Analyze the original link again, then choose Compare from its menu in Recent."
              : "In Recent, open the menu next to a file and choose Compare."}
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
  return (
    <ReportCompare
      baseReport={baseReport}
      reports={reports}
      onClose={() => void navigate({ to: "/app" })}
      requestTurnstileToken={requestTurnstileToken}
    />
  )
}

export const Route = createFileRoute("/app/compare")({
  validateSearch: (search) => {
    const parsed = validateCompareSearch(search)
    if (import.meta.env.DEV && import.meta.env.VITE_DEV_SEED === "1" && !parsed.item.length) {
      parsed.item =
        search.demo === "long-names"
          ? [sampleIds.longName, sampleIds.unbroken]
          : search.demo === "one"
            ? [sampleIds.master]
            : [sampleIds.master, sampleIds.alternate]
    }
    return parsed
  },
  head: () => ({ meta: [{ title: "Compare - MediaPeek" }] }),
  component: AppComparePage,
})
