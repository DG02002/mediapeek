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
import { Spinner } from "~/components/ui/spinner"
import { Tabs, TabsList, TabsPanel, TabsTab } from "~/components/ui/tabs"
import {
  mediaViews,
  useDefaultMediaView,
  useOutputDetail,
  selectOutput,
  describeOutput,
} from "~/features/settings/media-view-preference"
import type { MediaViewMode } from "~/features/settings/media-view-preference"
import { cn } from "~/lib/utils"
import { AnalysisProgressPanel } from "~/modules/analysis/analysis-progress-panel"
import { createBrowserAnalysisSessionForOutputs } from "~/modules/analysis/analysis-session"
import type { AnalysisSession, AnalysisProgress } from "~/modules/analysis/analysis-session"
import type { Timings } from "~/modules/analysis/analysis-timing"
import { useLazyOutput } from "~/modules/analysis/use-lazy-output"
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
  session?: Pick<AnalysisSession, "output" | "cancel">
  requestTurnstileToken?: () => Promise<string | null>
  initialTextView?: boolean
  reveal?: boolean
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
  const unsaved = stored && data[format] === undefined
  const {
    value,
    error: loadError,
    retry,
  } = useLazyOutput(session, requested, data[requested] === undefined && !unsaved && !refreshing, requestTurnstileToken)
  const raw = data[requested] ?? value
  const unavailable = unsaved && raw === undefined
  const label = describeOutput(requested)
  const output = useMemo(() => {
    if (format === "text" || raw === undefined) return raw
    try {
      return JSON.stringify(JSON.parse(raw), null, 2)
    } catch {
      return undefined
    }
  }, [raw, format])
  const error =
    raw === undefined
      ? loadError
      : output === undefined
        ? "The JSON saved in this browser is damaged. This isn’t a problem with your link. Analyze the link again to replace it."
        : undefined
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (full && event.key === "Escape") startTransition(() => setFull(false))
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => escape(event)
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])
  // The parent’s space-y adds a bottom margin, which would lift the full-screen box off the bottom edge.
  return (
    <div className={full ? "fixed inset-0 z-50 m-0 overflow-auto overscroll-contain bg-background" : undefined}>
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
          {error !== undefined ? (
            <ErrorAlert title={`Couldn’t load ${label}`}>{error}</ErrorAlert>
          ) : output === "" ? (
            <Alert variant="info" role="status">
              <Icon icon={InfoIcon} />
              <AlertDescription>
                MediaInfo returned no text for this file, so there is nothing to show here. To see the file’s details,
                open Options and choose View as → Default.
              </AlertDescription>
            </Alert>
          ) : unavailable ? (
            <Empty>
              <ReportEmptyHeader>
                <EmptyTitle>No text saved for this report</EmptyTitle>
                <EmptyDescription>Analyze the original link again to get the text version.</EmptyDescription>
              </ReportEmptyHeader>
            </Empty>
          ) : output === undefined ? (
            <Alert variant="info" role="status">
              <Spinner />
              <AlertTitle>Loading {label}…</AlertTitle>
              <AlertDescription>
                This version isn’t saved yet, so MediaPeek is reading the original link again to create it.
              </AlertDescription>
            </Alert>
          ) : (
            <div className="font-mono text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">
              {format === "text" ? <TextReport output={output} /> : output}
            </div>
          )}
          {error !== undefined && (raw === undefined || onReanalyze) && (
            <div className="mt-4 flex sm:mt-6">
              <Button type="button" onClick={() => (raw === undefined ? retry() : onReanalyze?.())}>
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
          The report saved in this browser is damaged. This isn’t a problem with your link. Go back and enter the link
          again.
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
      className={cn(
        "interactive-tracks",
        props.demo ? "sample-report flex flex-col gap-6" : "space-y-6",
        props.reveal && !override && "report-reveal"
      )}
    />
  )
  const content = (
    <div
      ref={containerRef}
      className={
        props.demo ? "w-full min-w-0 space-y-5 px-4 pt-3 pb-8 sm:px-8" : "w-full min-w-0 space-y-4 sm:space-y-6"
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
      {props.verificationError && <ErrorAlert title="Security check failed">{props.verificationError}</ErrorAlert>}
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
