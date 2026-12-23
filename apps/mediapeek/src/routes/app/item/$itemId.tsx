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
import { seed } from "~/dev/runtime"
import { AnalysisMotion, AnalysisProgressPanel } from "~/modules/analysis/analysis-progress-panel"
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

const AnalysisResultPage = ({
  reportId,
  analysis,
  initialTextView,
  reveal,
}: {
  readonly reportId: string
  readonly analysis: AnalysisResult
  reveal: boolean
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
      <MediaView
        reportId={reportId}
        initialTextView={initialTextView}
        reveal={reveal}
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
        onError={() =>
          setTurnstileError(
            "The security check didn’t finish. This isn’t a problem with your link. Reload the page, then try again."
          )
        }
      />
    </section>
  )
}

const MEDIA_FILENAME =
  /\.(?:3gp|aac|ac3|avi|dts|eac3|flac|flv|iso|m2ts|m4a|m4v|mka|mkv|mov|mp3|mp4|mpe?g|mts|mxf|ogg|ogv|opus|tar|thd|ts|vob|wav|webm|wmv|zip)$/i

function AnalysisHeader({ url, filename, connecting }: { url: string; filename?: string; connecting?: boolean }) {
  const urlFilename = extractFilenameFromUrl(url)
  return (
    <ReportHeader
      showBack
      title={filename || urlFilename || url}
      pending={
        connecting && (!filename || filename === urlFilename) && !MEDIA_FILENAME.test(urlFilename)
          ? "Connecting to source…"
          : undefined
      }
    >
      <p className="analysis-url w-full truncate text-xs text-muted-foreground sm:text-sm" title={url}>
        {url}
      </p>
    </ReportHeader>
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
    <section className="flex w-full flex-col gap-4 sm:gap-6">
      <AnalysisHeader url={item.url} filename={report?.filename} />
      {(report?.timings ?? item.timings) && (
        <AnalysisProgressPanel
          timings={report?.timings ?? item.timings}
          failed={report?.failedStep ?? item.failedStep}
        />
      )}
      <ErrorAlert title={interrupted ? "Analysis interrupted" : "Couldn’t analyze this link"}>
        {retryError ?? item.message}
      </ErrorAlert>
      <div className="flex flex-wrap gap-3">
        <Button type="button" loading={isRetrying} onClick={retry}>
          {interrupted ? "Resume analysis" : "Retry"}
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
              () => toast.error("Couldn’t delete this analysis. Reload the page, then try again.")
            )
          }}
        >
          Remove
        </Button>
      </div>
    </section>
  )
}

const StoredReportPage = ({ report, reveal }: { readonly report: StoredReport; reveal: boolean }) => (
  <section className="flex w-full flex-col gap-4">
    {seed?.textPreview(report.id) === "saved" ? (
      <MediaView
        reportId={report.id}
        stored
        initialTextView
        reveal={reveal}
        timings={report.timings}
        data={report.outputs}
        url={report.sourceUrl}
        warnings={report.warnings}
      />
    ) : (
      <StoredReportView report={report} reveal={reveal} />
    )}
  </section>
)

const MissingReportPage = () => (
  <Empty data-full-screen="">
    <ReportEmptyHeader>
      <EmptyTitle>Nothing found</EmptyTitle>
      <EmptyDescription>
        This report isn’t in this browser’s history. Enter the original link to analyze it again.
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
  const analyzing = analysisItem?.status === "analyzing" && storedReport?.status !== "done"
  const [reveal, setReveal] = useState(analyzing)
  if (analyzing && !reveal) setReveal(true)
  if (analysisItem?.status === "done" && analysisItem.analysis) {
    return (
      <AnalysisResultPage
        key={analysisItem.id}
        reportId={analysisItem.id}
        analysis={analysisItem.analysis}
        initialTextView={seed?.textPreview(analysisItem.id) === "live"}
        reveal={reveal}
      />
    )
  }
  if (analyzing) {
    const stage = analysisItem.progress?.stage
    return (
      <section className="flex w-full flex-col gap-4 sm:gap-6">
        <AnalysisHeader
          url={analysisItem.url}
          filename={analysisItem.progress?.filename ?? storedReport?.filename}
          connecting={!stage || stage === "request_received" || stage === "initial_fetch_started"}
        />
        <AnalysisProgressPanel progress={analysisItem.progress} />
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
          message:
            storedReport.failure ?? "The analysis stopped before it finished. Select Resume analysis to start again.",
        }}
      />
    )
  }
  if (storedReport) return <StoredReportPage key={storedReport.id} report={storedReport} reveal={reveal} />
  if (storedReports.isLoading) return null
  if (storedReports.error) return <ReportStorageError fullScreen message={storedReports.error} />
  return <MissingReportPage />
}

function AppItemPage() {
  const { itemId } = Route.useParams()
  const storedReports = useStoredReports({ recover: true, itemId })
  return (
    <AnalysisMotion key={itemId}>
      <AppItemRouteContent itemId={itemId} storedReports={storedReports} />
    </AnalysisMotion>
  )
}

export const Route = createFileRoute("/app/item/$itemId")({
  head: () => ({ meta: [{ title: "Media details - MediaPeek" }] }),
  component: AppItemPage,
})
