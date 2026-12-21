import { ArrowExpandIcon, ArrowShrink02Icon } from "@hugeicons/core-free-icons"
import type { AnalyzeWarningCode } from "@mediapeek/shared/analyze-contract"
import { Activity, ViewTransition, startTransition, useEffect, useEffectEvent, useMemo, useRef, useState } from "react"

import { Alert, AlertTitle, AlertDescription, AlertAction } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from "~/components/ui/empty"
import { Icon } from "~/components/ui/icon"
import { Skeleton } from "~/components/ui/skeleton"
import { cn } from "~/lib/utils"
import { createBrowserAnalysisSessionForOutputs } from "~/modules/analysis/analysis-session"
import type { AnalysisSession } from "~/modules/analysis/analysis-session"
import { parseMediaReport } from "~/modules/reports/media-report"

import { AnalysisWarningBanner } from "./media-view/analysis-warning-banner"
import { MediaHeader } from "./media-view/media-header"
import { MediaReportExport } from "./media-view/media-report-export"
import { MediaReportSections } from "./media-view/media-report-sections"
import { useMediaPngExport } from "./media-view/use-media-png-export"

type MediaViewData = Partial<Record<string, string>>
interface MediaViewProps {
  parsed?: ReturnType<typeof parseMediaReport>
  data: MediaViewData
  url: string
  warnings?: ReadonlyArray<AnalyzeWarningCode>
  session?: AnalysisSession
  requestTurnstileToken?: () => Promise<string | null>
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
    <div className={full ? "fixed inset-0 z-50 bg-background" : "rounded-lg border bg-muted/30"}>
      <div className="flex items-center justify-between border-b bg-muted/50 px-4 py-2">
        <span className="text-muted-foreground text-xs font-medium tracking-wider uppercase">Text Output</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => startTransition(() => setFull(!full))}
          title={full ? "Exit Full Screen (Esc)" : "Full Screen"}
        >
          <Icon icon={ArrowExpandIcon} altIcon={ArrowShrink02Icon} showAlt={full} size={14} />
          {full ? "Minimize" : "Maximize"}
        </Button>
      </div>
      {error !== undefined ? (
        <Alert variant="error">
          <AlertTitle>Could not load text output</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" onClick={() => setError(undefined)}>
              Retry
            </Button>
          </AlertAction>
        </Alert>
      ) : output === "" || (stored && output === undefined) ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{output === "" ? "Text output is empty" : "Text output unavailable"}</EmptyTitle>
            <EmptyDescription>
              {output === ""
                ? "The analyzer returned no text for this file."
                : "Text output was not saved with this report."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : output === undefined ? (
        <div role="status" aria-label="Loading text" className="space-y-3 p-4">
          {[1, 2, 3, 4, 5].map((line) => (
            <Skeleton key={line} className="h-4 w-3/4" />
          ))}
        </div>
      ) : (
        <pre
          className={cn(
            "overflow-auto scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent scrollbar-gutter-stable tab-4 tabular-nums p-4 font-mono text-xs leading-relaxed whitespace-pre sm:text-base sm:whitespace-pre-wrap",
            full ? "viewport-panel" : "viewport-limit sm:max-w-none"
          )}
        >
          {output}
        </pre>
      )}
    </div>
  )
}

export function MediaView(props: MediaViewProps) {
  const { data, url, warnings, requestTurnstileToken } = props
  const [isTextView, setText] = useState(false)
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
      <Alert variant="error">
        <AlertTitle>Analysis Error</AlertTitle>
        <AlertDescription>
          Unable to read this Media Report. Try analyzing the URL again. {parsedReport.error.message}
        </AlertDescription>
      </Alert>
    )
  }
  const { report } = parsedReport
  return (
    <div ref={containerRef} className="animate-in fade-in mx-auto w-full max-w-5xl space-y-6 pb-20">
      <AnalysisWarningBanner warnings={warnings} />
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
      <ViewTransition>
        {isTextView && <TextOutput {...props} session={session} />}
        <Activity mode={isTextView ? "hidden" : "visible"}>
          <MediaReportSections
            report={report}
            showOriginalTitles={showOriginalTitles}
            className="animate-in fade-in space-y-6 duration-300 interactive-tracks"
          />
        </Activity>
      </ViewTransition>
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
