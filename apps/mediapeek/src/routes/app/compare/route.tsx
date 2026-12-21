import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"

import { MediaSkeleton } from "~/components/media-skeleton"
import { buttonVariants } from "~/components/ui/button"
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent } from "~/components/ui/empty"
import { ReportCompare } from "~/modules/compare/report-compare"
import { validateCompareSearch } from "~/modules/compare/report-compare"
import { useStoredReports } from "~/modules/reports/use-stored-reports"

function AppComparePage() {
  const { item: itemIds } = Route.useSearch()
  const navigate = useNavigate()
  const reportsSnapshot = useStoredReports()
  const baseReport = reportsSnapshot.reports.find((report) => report.id === itemIds[0])
  if (reportsSnapshot.isLoading) return <MediaSkeleton />
  if (!baseReport) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Choose a report to compare</EmptyTitle>
          <EmptyDescription>Select Compare from a saved report’s menu to start a comparison.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link to="/app" className={buttonVariants({ variant: "outline" })}>
            Recent reports
          </Link>
        </EmptyContent>
      </Empty>
    )
  }
  return (
    <ReportCompare
      baseReport={baseReport}
      reports={reportsSnapshot.reports}
      onClose={() => void navigate({ to: "/app" })}
    />
  )
}

export const Route = createFileRoute("/app/compare")({
  validateSearch: (search) => {
    const parsed = validateCompareSearch(search)
    if (import.meta.env.DEV && import.meta.env.VITE_DEV_SEED === "1" && !parsed.item.length) {
      parsed.item = ["seed-master", "seed-alternate"]
    }
    return parsed
  },
  head: () => ({ meta: [{ title: "Compare Media Reports - MediaPeek" }] }),
  component: AppComparePage,
})
