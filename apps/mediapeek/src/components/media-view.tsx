import { ArrowExpandIcon, ArrowShrink02Icon } from "@hugeicons/core-free-icons"
import type { AnalyzeWarningCode } from "@mediapeek/shared/analyze-contract"
import { Activity, startTransition, useEffect, useEffectEvent, useMemo, useRef, useState } from "react"

import { ErrorAlert } from "~/components/error-alert"
import { ReportEmptyHeader } from "~/components/media-view/report-empty-header"
import { ReportHeader } from "~/components/media-view/report-header"
import { SectionHeading } from "~/components/section-heading"
import { Button } from "~/components/ui/button"
import { Empty, EmptyTitle, EmptyDescription } from "~/components/ui/empty"
import { Icon } from "~/components/ui/icon"
import { Skeleton } from "~/components/ui/skeleton"
import { AnalysisProgressPanel } from "~/modules/analysis/analysis-progress-panel"
import { createBrowserAnalysisSessionForOutputs } from "~/modules/analysis/analysis-session"
import type { AnalysisSession } from "~/modules/analysis/analysis-session"
import type { Timings } from "~/modules/analysis/analysis-timing"
import { parseMediaReport } from "~/modules/reports/media-report"

import { AnalysisWarningBanner } from "./media-view/analysis-warning-banner"
import { MediaHeader } from "./media-view/media-header"
import { MediaReportExport } from "./media-view/media-report-export"
import { MediaReportSections } from "./media-view/media-report-sections"
import { useMediaPngExport } from "./media-view/use-media-png-export"

type MediaViewData = Partial<Record<string, string>>
interface MediaViewProps {
  timings?: Timings
  verificationError?: string | null
  parsed?: ReturnType<typeof parseMediaReport>
  data: MediaViewData
  url: string
  warnings?: ReadonlyArray<AnalyzeWarningCode>
  session?: AnalysisSession
  requestTurnstileToken?: () => Promise<string | null>
  initialTextView?: boolean
  stored?: boolean
}

function TextOutput({
  session,
  requestTurnstileToken,
  data,
  stored = false,
}: MediaViewProps & { session: Pick<AnalysisSession, "output"> }) {
  const [error, setError] = useState<string>()
  const [text, setText] = useState<string>()
  const [full, setFull] = useState(false)
  const output = data.text ?? text
  useEffect(() => {
    if (stored || output !== undefined || error !== undefined) return
    const lifetime = new AbortController()
    void session.output("text", requestTurnstileToken).then(
      (value) => {
        if (!lifetime.signal.aborted) {
          setText(value)
        }
      },
      (error_: unknown) => {
        if (!lifetime.signal.aborted) {
          setError(error_ instanceof Error ? error_.message : "Unable to generate text.")
        }
      }
    )
    return () => lifetime.abort()
  }, [session, requestTurnstileToken, stored, output, error])
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (full && event.key === "Escape") startTransition(() => setFull(false))
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => escape(event)
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])
  return (
    <div className={full ? "fixed inset-0 z-50 overflow-auto bg-background" : undefined}>
      <section className={full ? "px-4 sm:px-8" : "min-w-0"}>
        <SectionHeading title="Text output" className={full ? "sticky top-0 bg-background pt-4" : undefined}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => startTransition(() => setFull(!full))}
            title={full ? "Exit Full Screen (Esc)" : "Full Screen"}
          >
            <Icon icon={full ? ArrowShrink02Icon : ArrowExpandIcon} />
            {full ? "Minimize" : "Maximize"}
          </Button>
        </SectionHeading>
        {error !== undefined ? (
          <ErrorAlert
            title="Could not load text output"
            action={
              <Button variant="outline" size="sm" onClick={() => setError(undefined)}>
                Retry
              </Button>
            }
          >
            {error}
          </ErrorAlert>
        ) : output === "" || (stored && output === undefined) ? (
          <Empty>
            <ReportEmptyHeader>
              <EmptyTitle>{output === "" ? "Text output is empty" : "Text output unavailable"}</EmptyTitle>
              <EmptyDescription>
                {output === ""
                  ? "MediaInfo returned an empty text report for this file. Switch to the report view to see its metadata."
                  : "This report has no saved text. Analyze the original media URL again to request a new copy."}
              </EmptyDescription>
            </ReportEmptyHeader>
          </Empty>
        ) : output === undefined ? (
          <div role="status" aria-label="Loading text" className="space-y-3">
            {[1, 2, 3, 4, 5].map((line) => (
              <Skeleton key={line} className="h-4 w-3/4" />
            ))}
          </div>
        ) : (
          <pre className="max-w-full overflow-auto tab-4 tabular-nums font-mono text-xs leading-relaxed whitespace-pre sm:text-sm">
            {output}
          </pre>
        )}
      </section>
    </div>
  )
}

export function MediaView(props: MediaViewProps) {
  const { data, url, warnings, requestTurnstileToken } = props
  const [isTextView, setText] = useState(props.initialTextView ?? false)
  const [showOriginalTitles, setOriginal] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const session = useMemo(
    () => props.session ?? createBrowserAnalysisSessionForOutputs({ url, outputs: data }),
    [data, url, props.session]
  )
  useEffect(
    () => () => {
      if (!props.session) {
        session.cancel()
      }
    },
    [session, props.session]
  )
  useEffect(() => {
    const element = containerRef.current
    if (element && element.getBoundingClientRect().top < 0) {
      element.scrollIntoView({ behavior: "instant" })
    }
  }, [isTextView])
  const parsedReport = useMemo(
    () => props.parsed ?? parseMediaReport({ json: data.json ?? "", sourceUrl: url }),
    [props.parsed, data.json, url]
  )
  const { handleExportPng, isExportingPng, mediaReportExportRef, exportTheme } = useMediaPngExport(
    parsedReport.ok ? parsedReport.report.file.displayName : "Unknown"
  )
  if (!parsedReport.ok) {
    return (
      <div className="space-y-6">
        <ReportHeader title={url} />
        <ErrorAlert title="Couldn’t read the report">
          The report data is invalid. Go back and analyze the media URL above again.
        </ErrorAlert>
      </div>
    )
  }
  const { report } = parsedReport
  return (
    <div ref={containerRef} className="w-full space-y-6 pb-20">
      <MediaHeader
        url={url}
        report={report}
        isTextView={isTextView}
        setIsTextView={(value) => startTransition(() => setText(value))}
        showOriginalTitles={showOriginalTitles}
        setShowOriginalTitles={(value) => startTransition(() => setOriginal(value))}
        stored={props.stored === true}
        data={data}
        session={session}
        requestTurnstileToken={requestTurnstileToken}
        onExportPng={handleExportPng}
        isExportingPng={isExportingPng}
      />
      {props.timings && <AnalysisProgressPanel timings={props.timings} warnings={warnings} />}
      <AnalysisWarningBanner warnings={warnings} />
      {props.verificationError && <ErrorAlert title="Verification failed">{props.verificationError}</ErrorAlert>}
      {isTextView && <TextOutput {...props} session={session} />}
      <Activity mode={isTextView ? "hidden" : "visible"}>
        <MediaReportSections
          report={report}
          showOriginalTitles={showOriginalTitles}
          className="space-y-6 interactive-tracks"
        />
      </Activity>
      {report.container && exportTheme && (
        <MediaReportExport
          theme={exportTheme}
          ref={mediaReportExportRef}
          report={report}
          showOriginalTitles={showOriginalTitles}
        />
      )}
    </div>
  )
}
