import { ArrowExpandIcon, ArrowShrink02Icon, InfoIcon } from "@hugeicons/core-free-icons"
import type { AnalyzeWarningCode } from "@mediapeek/shared/analyze-contract"
import { Activity, startTransition, useEffect, useEffectEvent, useMemo, useRef, useState } from "react"

import { BrowserWindow } from "~/components/browser-window"
import { ErrorAlert } from "~/components/error-alert"
import { ReportEmptyHeader } from "~/components/media-view/report-empty-header"
import { ReportHeader } from "~/components/media-view/report-header"
import { SectionHeading } from "~/components/section-heading"
import { Alert, AlertTitle, AlertDescription } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import { Empty, EmptyTitle, EmptyDescription } from "~/components/ui/empty"
import { Icon } from "~/components/ui/icon"
import { Tabs, TabsList, TabsPanel, TabsTab } from "~/components/ui/tabs"
import {
  mediaViews,
  useDefaultMediaView,
  useOutputDetail,
  selectOutput,
} from "~/features/settings/media-view-preference"
import type { MediaViewMode } from "~/features/settings/media-view-preference"
import { AnalysisProgressPanel } from "~/modules/analysis/analysis-progress-panel"
import { createBrowserAnalysisSessionForOutputs } from "~/modules/analysis/analysis-session"
import type { AnalysisSession, AnalysisProgress } from "~/modules/analysis/analysis-session"
import type { Timings } from "~/modules/analysis/analysis-timing"
import { parseMediaReport } from "~/modules/reports/media-report"

import { AnalysisWarningBanner } from "./media-view/analysis-warning-banner"
import { MediaHeader } from "./media-view/media-header"
import { MediaReportSections } from "./media-view/media-report-sections"

type MediaViewData = Partial<Record<string, string>>
interface MediaViewProps {
  reportId?: string
  timings?: Timings
  verificationError?: string | null
  parsed?: ReturnType<typeof parseMediaReport>
  data: MediaViewData
  url: string
  warnings?: ReadonlyArray<AnalyzeWarningCode>
  session?: AnalysisSession
  requestTurnstileToken?: () => Promise<string | null>
  initialTextView?: boolean
  demo?: boolean
  stored?: boolean
  onReanalyze?: () => void
  refreshing?: { progress?: AnalysisProgress }
}

function TextReport({ output }: { output: string }) {
  return useMemo(() => {
    const parts = output.split(
      /^((?:General|Video|Audio|Text|Menu|Image|Other|Chapters)(?: #\d+)?\r?\n|[^\r\n]{1,80}?[ \t]+: )/m
    )
    return parts.map((part, index) => {
      if (index % 2 === 0) return part
      if (part.endsWith("\n")) {
        return <SectionHeading key={index} title={part} className="font-sans whitespace-normal min-h-11" />
      }
      return (
        <span key={index} className="text-foreground/70 whitespace-normal lg:whitespace-pre-wrap">
          {part}
        </span>
      )
    })
  }, [output])
}

function RawOutput({
  demo,
  format,
  session,
  requestTurnstileToken,
  data,
  stored = false,
  onReanalyze,
  refreshing,
}: MediaViewProps & { format: "json" | "text"; session: Pick<AnalysisSession, "output"> }) {
  const [full, setFull] = useState(false)
  const detail = useOutputDetail()
  const requested = selectOutput(format, detail)
  const [result, setResult] = useState<{ key: typeof requested; value?: string; error?: string }>()
  const current = result?.key === requested ? result : undefined
  const raw = data[requested] ?? current?.value
  const unavailable = stored && data[format] === undefined && raw === undefined
  const missingNormal = detail === "normal" && raw === undefined && !unavailable
  const label = format === "json" ? "JSON" : "text"
  const output = useMemo(() => {
    if (format === "text" || raw === undefined) return raw
    try {
      return JSON.stringify(JSON.parse(raw), null, 2)
    } catch {
      return undefined
    }
  }, [raw, format])
  const error = raw === undefined ? current?.error : output === undefined ? "The saved JSON is invalid." : undefined
  useEffect(() => {
    if (unavailable || refreshing || raw !== undefined || error !== undefined) return
    const lifetime = new AbortController()
    void session.output(requested, requestTurnstileToken).then(
      (value) => {
        if (!lifetime.signal.aborted) setResult({ key: requested, value })
      },
      (error_: unknown) => {
        if (!lifetime.signal.aborted) {
          setResult({ key: requested, error: error_ instanceof Error ? error_.message : "Unable to generate output." })
        }
      }
    )
    return () => lifetime.abort()
  }, [session, requestTurnstileToken, unavailable, refreshing, requested, raw, error])
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (full && event.key === "Escape") startTransition(() => setFull(false))
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => escape(event)
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])
  return (
    <div className={full ? "fixed inset-0 z-50 overflow-auto overscroll-contain bg-background" : undefined}>
      <div className={full ? "flow-root p-4 sm:p-8" : "flow-root min-w-0"}>
        {(output || full) && (
          <div className="float-right mb-2 ms-3">
            <Button
              variant="outline"
              size="sm"
              disabled={demo}
              onClick={() => startTransition(() => setFull(!full))}
              title={full ? "Minimize (Esc)" : "Maximize"}
            >
              <Icon icon={full ? ArrowShrink02Icon : ArrowExpandIcon} />
              {full ? "Minimize" : "Maximize"}
            </Button>
          </div>
        )}
        <section aria-label={format === "json" ? "JSON output" : "Text output"}>
          {format === "json" && <SectionHeading title="JSON" className="min-h-11" />}
          {missingNormal ? (
            <Alert variant="info" role="status">
              <Icon icon={InfoIcon} />
              <AlertTitle>{error ? `Normal ${label} unavailable` : `Loading normal ${label}…`}</AlertTitle>
              <AlertDescription>
                {error
                  ? "Only full details were saved. Retry or turn on Full Details in Options."
                  : "Analyzing the original URL to get normal details."}
              </AlertDescription>
            </Alert>
          ) : error !== undefined ? (
            <ErrorAlert title={`Could not load ${label} output`}>{error}</ErrorAlert>
          ) : output === "" ? (
            <Alert variant="info" role="status">
              <Icon icon={InfoIcon} />
              <AlertDescription>
                This report has no text to display. Choose View as → Default from the file menu to see the metadata.
              </AlertDescription>
            </Alert>
          ) : unavailable ? (
            <Empty>
              <ReportEmptyHeader>
                <EmptyTitle>Text output unavailable</EmptyTitle>
                <EmptyDescription>
                  No text was saved for this file. Analyze the original media URL again to request a new copy.
                </EmptyDescription>
              </ReportEmptyHeader>
            </Empty>
          ) : output === undefined ? (
            <span role="status" className="sr-only">
              Loading {label} output…
            </span>
          ) : (
            <div className="font-mono text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">
              {format === "text" ? <TextReport output={output} /> : output}
            </div>
          )}
          {error !== undefined && (raw === undefined || onReanalyze) && (
            <div className="mt-4 flex sm:mt-6">
              <Button type="button" onClick={() => (raw === undefined ? setResult(undefined) : onReanalyze?.())}>
                Retry
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export function MediaView(props: MediaViewProps) {
  const { data, url, warnings, requestTurnstileToken } = props
  const preference = useDefaultMediaView()
  const [override, setMode] = useState<MediaViewMode>()
  const mode = override ?? (props.demo ? "default" : props.initialTextView ? "text" : preference)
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
    if (!props.demo && element && element.getBoundingClientRect().top < 0) {
      element.scrollIntoView({ behavior: "instant" })
    }
  }, [mode, props.demo])
  const parsedReport = useMemo(
    () => props.parsed ?? parseMediaReport({ json: data.json ?? "", sourceUrl: url }),
    [props.parsed, data.json, url]
  )
  if (!parsedReport.ok) {
    return (
      <div className="space-y-6">
        <ReportHeader sticky={!props.demo} showBack={Boolean(props.reportId)} title={url} />
        <ErrorAlert title="Couldn’t read the metadata">
          The saved data is invalid. Go back and paste the original URL again.
        </ErrorAlert>
      </div>
    )
  }
  const { report } = parsedReport
  const raw = mode !== "default" && <RawOutput key={mode} format={mode} {...props} session={session} />
  const sections = (
    <MediaReportSections
      report={report}
      showOriginalTitles={showOriginalTitles}
      className={props.demo ? "sample-report flex flex-col gap-6 interactive-tracks" : "space-y-6 interactive-tracks"}
    />
  )
  const content = (
    <div
      ref={containerRef}
      className={
        props.demo ? "w-full min-w-0 space-y-5 px-4 pt-3 pb-8 sm:px-8" : "w-full min-w-0 space-y-4 pb-20 sm:space-y-6"
      }
    >
      <MediaHeader
        demo={props.demo}
        reportId={props.reportId}
        url={url}
        view={{
          report,
          mode,
          onReanalyze: props.onReanalyze,
          refreshing: Boolean(props.refreshing),
          setMode: (value) => startTransition(() => setMode(value)),
          showOriginalTitles,
          setShowOriginalTitles: (value) => startTransition(() => setOriginal(value)),
        }}
        stored={props.stored === true}
        data={data}
        session={session}
        requestTurnstileToken={requestTurnstileToken}
      />
      {props.refreshing ? (
        <AnalysisProgressPanel progress={props.refreshing.progress} />
      ) : (
        props.timings && <AnalysisProgressPanel timings={props.timings} warnings={warnings} />
      )}
      <AnalysisWarningBanner warnings={warnings} />
      {props.verificationError && <ErrorAlert title="Verification failed">{props.verificationError}</ErrorAlert>}
      {props.demo ? (
        <div className="relative">
          <div className={raw ? "invisible" : undefined} inert={Boolean(raw)} aria-hidden={Boolean(raw)}>
            {sections}
          </div>
          {raw && <div className="absolute inset-x-0 top-0 -bottom-8 overflow-clip mask-b-from-90%">{raw}</div>}
        </div>
      ) : (
        <>
          {raw}
          <Activity mode={raw ? "hidden" : "visible"}>{sections}</Activity>
        </>
      )}
    </div>
  )
  if (!props.demo) return content
  return (
    <Tabs
      value={mode}
      onValueChange={(next) => {
        const selected = mediaViews.find(({ value }) => value === next)
        if (selected) startTransition(() => setMode(selected.value))
      }}
    >
      <TabsList aria-label="Sample view" className="mx-auto" activateOnFocus>
        {mediaViews.map(({ value, label }) => (
          <TabsTab key={value} value={value}>
            {label}
          </TabsTab>
        ))}
      </TabsList>
      <BrowserWindow address="mediapeek.dg02002.workers.dev/">
        {mediaViews.map(({ value }) => (
          <TabsPanel key={value} value={value}>
            {mode === value && content}
          </TabsPanel>
        ))}
      </BrowserWindow>
    </Tabs>
  )
}
