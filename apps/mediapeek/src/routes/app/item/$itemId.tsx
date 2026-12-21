import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { extractFilenameFromUrl } from "@mediapeek/shared/filename"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { useEffect, useMemo, useState, useSyncExternalStore } from "react"

import { ErrorAlert } from "~/components/error-alert"
import { MediaView } from "~/components/media-view"
import { ReportEmptyHeader } from "~/components/media-view/report-empty-header"
import { ReportHeader } from "~/components/media-view/report-header"
import { toast } from "~/components/notifications"
import { Button, buttonVariants } from "~/components/ui/button"
import { Empty, EmptyTitle, EmptyDescription, EmptyContent } from "~/components/ui/empty"
import { Icon } from "~/components/ui/icon"
import { seed } from "~/dev/runtime"
import { AnalysisProgressPanel } from "~/modules/analysis/analysis-progress-panel"
import { createBrowserAnalysisSession } from "~/modules/analysis/analysis-session"
import type { AnalysisResult } from "~/modules/analysis/analysis-session"
import type { AnalysisItem } from "~/modules/analysis/analysis-store"
import { TurnstileTokenDialog } from "~/modules/analysis/turnstile-token-dialog"
import { useAnalysis } from "~/modules/analysis/use-analysis"
import { useTurnstileVerification } from "~/modules/analysis/use-turnstile-verification"
import { parseMediaReport } from "~/modules/reports/media-report"
import type { StoredReport } from "~/modules/reports/report-storage"
import { reportStorageStore } from "~/modules/reports/report-storage"
import { ReportStorageError } from "~/modules/reports/report-storage-error"
import { StoredReportView } from "~/modules/reports/stored-report-view"
import { useStoredReports } from "~/modules/reports/use-stored-reports"

const RecentReportsLink = () => (
  <Link to="/app" className={buttonVariants({ variant: "ghost", className: "self-start -ms-3" })}>
    <Icon icon={ArrowLeft01Icon} />
    Back
  </Link>
)

const AnalysisResultPage = ({
  analysis,
  initialTextView,
}: {
  readonly analysis: AnalysisResult
  initialTextView?: boolean
}) => {
  const [turnstileError, setTurnstileError] = useState<string | null>(null)
  const session = useMemo(
    () => seed?.createItemSession(analysis) ?? createBrowserAnalysisSession({ initialAnalysis: analysis }),
    [analysis]
  )
  useEffect(() => () => session.cancel(), [session])
  const sessionSnapshot = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const turnstile = useTurnstileVerification()
  const currentAnalysis = sessionSnapshot.phase === "ready" ? sessionSnapshot.analysis : analysis
  const {
    outputs: { json = "" },
    url,
  } = currentAnalysis
  const parsed = useMemo(() => parseMediaReport({ json, sourceUrl: url }), [json, url])
  return (
    <section className="flex w-full flex-col gap-4">
      <RecentReportsLink />
      <MediaView
        initialTextView={initialTextView}
        timings={currentAnalysis.timings}
        verificationError={turnstileError}
        parsed={parsed}
        data={currentAnalysis.outputs}
        url={currentAnalysis.url}
        warnings={currentAnalysis.warnings}
        session={session}
        requestTurnstileToken={turnstile.requestToken}
      />
      <TurnstileTokenDialog
        verification={turnstile}
        onError={() => setTurnstileError("Security check failed. Refresh the page and try again.")}
      />
    </section>
  )
}

const AnalysisFailurePage = ({
  item,
  interrupted = false,
  report,
}: {
  report?: StoredReport
  readonly item: AnalysisItem
  interrupted?: boolean
}) => {
  const { analysisStore, requestTurnstileToken: requestAnalysisToken } = useAnalysis()
  const navigate = useNavigate()
  const [retryError, setRetryError] = useState<string | null>(null)
  const [isRetrying, setIsRetrying] = useState(false)
  const retry = () => {
    setIsRetrying(true)
    const result = analysisStore.retry(item.id, undefined, requestAnalysisToken, item.url)
    if (result.kind === "error") {
      setIsRetrying(false)
      setRetryError(result.message)
    } else {
      setRetryError(null)
    }
  }
  return (
    <section className="flex w-full flex-col gap-4">
      <RecentReportsLink />
      <ReportHeader title={item.url} />
      <div className="space-y-6">
        {(report?.timings ?? item.timings) && (
          <AnalysisProgressPanel
            timings={report?.timings ?? item.timings}
            failed={report?.failedStep ?? item.failedStep}
          />
        )}
        <ErrorAlert title={interrupted ? "Analysis interrupted" : "Analysis failed"}>
          {retryError ?? item.message}
        </ErrorAlert>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="button" loading={isRetrying} onClick={retry}>
          {interrupted ? "Resume analysis" : "Retry analysis"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void reportStorageStore.delete(item.id).then(
              () => {
                analysisStore.remove(item.id)
                void navigate({ to: "/app" })
              },
              () => toast.error("Could not delete this analysis.")
            )
          }}
        >
          Remove
        </Button>
      </div>
    </section>
  )
}

const StoredReportPage = ({ report }: { readonly report: StoredReport }) => (
  <section className="flex w-full flex-col gap-4">
    <RecentReportsLink />
    {seed?.textPreview(report.id) === "saved" ? (
      <MediaView
        stored
        initialTextView
        timings={report.timings}
        data={report.outputs}
        url={report.sourceUrl}
        warnings={report.warnings}
      />
    ) : (
      <StoredReportView report={report} />
    )}
  </section>
)

const MissingReportPage = () => (
  <Empty data-not-found="">
    <ReportEmptyHeader>
      <EmptyTitle>Report not found</EmptyTitle>
      <EmptyDescription>
        This report isn’t saved in this browser. Go back and paste the original media URL to analyze it again.
      </EmptyDescription>
    </ReportEmptyHeader>
    <EmptyContent>
      <Link to="/app" className={buttonVariants({ variant: "outline" })}>
        Back
      </Link>
    </EmptyContent>
  </Empty>
)
const AppItemRouteContent = ({
  itemId,
  storedReports,
}: {
  readonly itemId: string | undefined
  readonly storedReports: ReturnType<typeof useStoredReports>
}) => {
  const { snapshot, remoteProgress } = useAnalysis()
  const storedReport = storedReports.reports.find((report) => report.id === itemId)
  const analysisItem: AnalysisItem | undefined =
    snapshot.items.find((item) => item.id === itemId) ??
    (storedReport?.status === "analyzing"
      ? {
          id: storedReport.id,
          url: storedReport.sourceUrl,
          status: "analyzing",
          progress: remoteProgress.get(storedReport.id),
        }
      : undefined)
  if (analysisItem?.status === "done" && analysisItem.analysis) {
    return (
      <AnalysisResultPage
        key={analysisItem.id}
        analysis={analysisItem.analysis}
        initialTextView={seed?.textPreview(analysisItem.id) === "live"}
      />
    )
  }
  if (analysisItem?.status === "analyzing") {
    return (
      <section className="flex w-full flex-col gap-4">
        <RecentReportsLink />
        <div className="space-y-6">
          <ReportHeader title={extractFilenameFromUrl(analysisItem.url) || analysisItem.url}>
            <p className="w-full truncate text-sm text-muted-foreground" title={analysisItem.url}>
              {analysisItem.url}
            </p>
          </ReportHeader>
          <AnalysisProgressPanel progress={analysisItem.progress} />
        </div>
      </section>
    )
  }
  if (analysisItem?.status === "error") return <AnalysisFailurePage item={analysisItem} report={storedReport} />
  if (storedReport && storedReport.status !== "done") {
    return (
      <AnalysisFailurePage
        report={storedReport}
        interrupted={storedReport.status === "interrupted" || storedReport.status === "queued"}
        item={{
          id: storedReport.id,
          url: storedReport.sourceUrl,
          status: "error",
          message: storedReport.failure ?? "Select Resume analysis to check the media URL again.",
        }}
      />
    )
  }
  if (storedReport) return <StoredReportPage key={storedReport.id} report={storedReport} />
  if (storedReports.isLoading) return null
  if (storedReports.error) return <ReportStorageError message={storedReports.error} />
  return <MissingReportPage />
}

function AppItemPage() {
  const { itemId } = Route.useParams()
  const storedReports = useStoredReports({ recover: true, itemId })
  return <AppItemRouteContent itemId={itemId} storedReports={storedReports} />
}

export const Route = createFileRoute("/app/item/$itemId")({
  head: () => ({ meta: [{ title: "Media Report - MediaPeek" }] }),
  component: AppItemPage,
})
