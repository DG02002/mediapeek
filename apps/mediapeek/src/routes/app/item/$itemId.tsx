import { AlertCircleIcon, ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { useEffect, useMemo, useState, useSyncExternalStore } from "react"

import { MediaSkeleton } from "~/components/media-skeleton"
import { MediaView } from "~/components/media-view"
import { toast } from "~/components/notifications"
import { Alert, AlertTitle, AlertDescription } from "~/components/ui/alert"
import { Button, buttonVariants } from "~/components/ui/button"
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent } from "~/components/ui/empty"
import { Icon } from "~/components/ui/icon"
import { Progress } from "~/components/ui/progress"
import { Spinner } from "~/components/ui/spinner"
import { seed } from "~/dev/runtime"
import type { AnalysisQueueItem } from "~/modules/analysis/analysis-queue"
import { createBrowserAnalysisSession } from "~/modules/analysis/analysis-session"
import type { AnalysisResult } from "~/modules/analysis/analysis-session"
import { TurnstileTokenDialog } from "~/modules/analysis/turnstile-token-dialog"
import { useAnalysisQueue } from "~/modules/analysis/use-analysis-queue"
import { useTurnstileVerification } from "~/modules/analysis/use-turnstile-verification"
import { parseMediaReport } from "~/modules/reports/media-report"
import type { StoredReport } from "~/modules/reports/report-storage"
import { SaveReportButton } from "~/modules/reports/save-report-button"
import { StoredReportView } from "~/modules/reports/stored-report-view"
import { useStoredReports } from "~/modules/reports/use-stored-reports"

const RecentReportsLink = () => (
  <Link to="/app" className={buttonVariants({ variant: "ghost" })}>
    <Icon icon={ArrowLeft01Icon} size={16} />
    Recent reports
  </Link>
)

const AnalysisResultPage = ({ analysis }: { readonly analysis: AnalysisResult }) => {
  const { queue } = useAnalysisQueue()
  const { itemId } = Route.useParams()
  const navigate = useNavigate()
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <RecentReportsLink />
        <SaveReportButton
          analysis={currentAnalysis}
          filename={parsed.ok ? parsed.report.file.displayName : undefined}
          session={session}
          requestTurnstileToken={turnstile.requestToken}
          onSaved={async (report) => {
            await navigate({ to: "/app/item/$itemId", params: { itemId: report.id }, replace: true })
            queue.remove(itemId)
          }}
        />
      </div>
      {turnstileError && (
        <Alert variant="error">
          <Icon icon={AlertCircleIcon} size={16} />
          <AlertTitle>Verification failed</AlertTitle>
          <AlertDescription>{turnstileError}</AlertDescription>
        </Alert>
      )}
      <MediaView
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

const AnalysisProgressPage = ({
  item,
  isActive,
  onCancel,
}: {
  readonly item: AnalysisQueueItem
  readonly isActive: boolean
  readonly onCancel: () => void
}) => {
  const title = isActive ? (item.progress?.title ?? "Analyzing media") : "Waiting for the current analysis to finish"
  const message = isActive
    ? (item.progress?.message ?? "Connecting to the analyzer.")
    : "Your analysis will start shortly."
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <RecentReportsLink />
      <Alert>
        <Spinner />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>
          <span className="block break-all">{item.url}</span>
          <span className="mt-1 block">{message}</span>
          {isActive && <Progress aria-label={title} value={null} />}
        </AlertDescription>
      </Alert>
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancel analysis
      </Button>
    </section>
  )
}

const AnalysisFailurePage = ({ item }: { readonly item: AnalysisQueueItem }) => {
  const { queue, requestTurnstileToken: requestQueueTurnstileToken } = useAnalysisQueue()
  const navigate = useNavigate()
  const [retryError, setRetryError] = useState<string | null>(null)
  const turnstile = useTurnstileVerification()
  const [isRetrying, setIsRetrying] = useState(false)
  const retry = () => {
    setIsRetrying(true)
    const result = queue.retry(item.id, undefined, requestQueueTurnstileToken)
    if (result.kind === "error") {
      setIsRetrying(false)
      setRetryError(result.message)
    } else {
      setRetryError(null)
    }
  }
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <RecentReportsLink />
      <Alert variant="error">
        <Icon icon={AlertCircleIcon} size={16} />
        <AlertTitle>Analysis failed</AlertTitle>
        <AlertDescription>
          <span className="block break-all">{item.url}</span>
          <span className="mt-1 block">{retryError ?? item.message}</span>
        </AlertDescription>
      </Alert>
      <div className="flex flex-wrap gap-3">
        <Button type="button" loading={isRetrying} onClick={retry}>
          Retry analysis
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void navigate({ to: "/app" }).then(() => queue.remove(item.id))
          }}
        >
          Remove
        </Button>
      </div>
      <TurnstileTokenDialog
        verification={turnstile}
        onError={() => setRetryError("Security check failed. Refresh the page and try again.")}
      />
    </section>
  )
}

const StoredReportPage = ({ report }: { readonly report: StoredReport }) => (
  <section className="flex w-full flex-col gap-4">
    <RecentReportsLink />
    <StoredReportView report={report} />
  </section>
)

const UnavailableReportPage = () => (
  <Empty>
    <EmptyHeader>
      <EmptyTitle>Report unavailable</EmptyTitle>
      <EmptyDescription>This analysis is no longer active and no saved report matches this URL.</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>
      <RecentReportsLink />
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
  const navigate = useNavigate()
  const { queue, snapshot } = useAnalysisQueue()
  const queueItem = snapshot.items.find((item) => item.id === itemId)
  const storedReport = storedReports.reports.find((report) => report.id === itemId)
  const activeItem = snapshot.items.find((item) => item.id === snapshot.activeItemId)
  if (queueItem?.status === "done" && queueItem.analysis) {
    return <AnalysisResultPage key={queueItem.id} analysis={queueItem.analysis} />
  }
  if (storedReport) {
    return <StoredReportPage key={storedReport.id} report={storedReport} />
  }
  if (queueItem?.status === "queued" || queueItem?.status === "analyzing") {
    return (
      <AnalysisProgressPage
        item={queueItem}
        isActive={activeItem?.id === queueItem.id}
        onCancel={() => {
          queue.remove(queueItem.id)
          toast.info("Analysis cancelled")
          void navigate({ to: "/app" })
        }}
      />
    )
  }
  if (queueItem?.status === "error") return <AnalysisFailurePage item={queueItem} />
  if (storedReports.isLoading) return <MediaSkeleton />
  return <UnavailableReportPage />
}

function AppItemPage() {
  const { itemId } = Route.useParams()
  const storedReports = useStoredReports()
  return <AppItemRouteContent itemId={itemId} storedReports={storedReports} />
}

export const Route = createFileRoute("/app/item/$itemId")({
  head: () => ({ meta: [{ title: "Media Report - MediaPeek" }] }),
  component: AppItemPage,
})
