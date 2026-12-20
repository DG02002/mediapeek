import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"

import { MediaSkeleton } from "~/components/media-skeleton"
import { buttonVariants } from "~/components/ui/button"
import { ReportCompare } from "~/modules/compare/report-compare"
import type { CompareSearch } from "~/modules/compare/report-compare"
import { useStoredReports } from "~/modules/reports/use-stored-reports"

function AppComparePage() {
  const { item: itemIds } = Route.useSearch()
  const navigate = useNavigate()
  const reportsSnapshot = useStoredReports()

  const baseReport = reportsSnapshot.reports.find(
    (report) => report.id === itemIds[0]
  )

  if (reportsSnapshot.isLoading) {
    return <MediaSkeleton />
  }

  if (!baseReport) {
    return (
      <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <h1 className="font-heading text-2xl font-semibold">
          Choose a report to compare
        </h1>
        <p className="text-muted-foreground text-sm">
          Select Compare from a saved report’s menu to start a comparison.
        </p>
        <Link
          to="/app"
          className={buttonVariants({
            variant: "outline",
            className: "self-start",
          })}
        >
          Recent reports
        </Link>
      </section>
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
    const { format, item } = search
    const validatedSearch: CompareSearch = {
      item:
        typeof item === "string"
          ? [item]
          : Array.isArray(item)
            ? item
                .filter((id): id is string => typeof id === "string")
                .slice(0, 2)
            : [],
    }
    if (format === "text" || format === "json") {
      validatedSearch.format = format
    }
    return validatedSearch
  },
  head: () => ({ meta: [{ title: "Compare Media Reports - MediaPeek" }] }),
  component: AppComparePage,
})
