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
import { useDefaultMediaView } from "~/features/settings/media-view-preference"
import type { MediaViewMode } from "~/features/settings/media-view-preference"
import { AnalysisProgressPanel } from "~/modules/analysis/analysis-progress-panel"
import { createBrowserAnalysisSessionForOutputs } from "~/modules/analysis/analysis-session"
import type { AnalysisSession } from "~/modules/analysis/analysis-session"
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
}

function TextReport({ output }: { output: string }) {
  return useMemo(() => {
    const parts = output.split(/^([^\r\n]{1,80}?[ \t]+: )/m)
    return parts.map((part, index) =>
      index % 2 === 0 ? (
        part
      ) : (
        <span key={index} className="text-foreground/70 whitespace-normal sm:whitespace-pre-wrap">
          {part}
        </span>
      )
    )
  }, [output])
}

function RawOutput({
  format,
  session,
  requestTurnstileToken,
  data,
  stored = false,
}: MediaViewProps & { format: "json" | "text"; session: Pick<AnalysisSession, "output"> }) {
  const [error, setError] = useState<string>()
  const [text, setText] = useState<string>()
  const [full, setFull] = useState(false)
  const output = useMemo(() => {
    if (format === "text") return data.text ?? text
    return JSON.stringify(JSON.parse(data.json ?? "{}"), null, 2)
  }, [data.json, data.text, format, text])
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
    <div className={full ? "fixed inset-0 z-50 overflow-auto overscroll-contain bg-background" : undefined}>
      <section
        aria-label={format === "json" ? "JSON output" : "Text output"}
        className={full ? "p-4 sm:p-8" : "min-w-0"}
      >
        {format === "json" && <SectionHeading title="JSON output" />}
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
                  ? "MediaInfo returned empty text for this file. Choose Default from the file menu to see the metadata."
                  : "No text was saved for this file. Analyze the original media URL again to request a new copy."}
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
          <div className="flex items-start gap-2 sm:gap-4">
            <pre className="min-w-0 flex-1 tab-4 font-mono text-xs leading-relaxed whitespace-pre-wrap wrap-anywhere sm:text-sm">
              {format === "text" ? <TextReport output={output} /> : output}
            </pre>
            <div className="sticky bottom-4 shrink-0 self-end">
              <Button
                variant="outline"
                size="icon-lg"
                onClick={() => startTransition(() => setFull(!full))}
                aria-label={full ? "Minimize" : "Maximize"}
                title={full ? "Minimize (Esc)" : "Maximize"}
              >
                <Icon icon={full ? ArrowShrink02Icon : ArrowExpandIcon} />
              </Button>
            </div>
          </div>
        )}
      </section>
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
    if (element && element.getBoundingClientRect().top < 0) {
      element.scrollIntoView({ behavior: "instant" })
    }
  }, [mode])
  const parsedReport = useMemo(
    () => props.parsed ?? parseMediaReport({ json: data.json ?? "", sourceUrl: url }),
    [props.parsed, data.json, url]
  )
  if (!parsedReport.ok) {
    return (
      <div className="space-y-6">
        <ReportHeader showBack={Boolean(props.reportId)} title={url} />
        <ErrorAlert title="Couldn’t read the metadata">
          The saved data is invalid. Go back and paste the original URL again.
        </ErrorAlert>
      </div>
    )
  }
  const { report } = parsedReport
  return (
    <div ref={containerRef} className="w-full min-w-0 space-y-4 pb-20 sm:space-y-6">
      <MediaHeader
        reportId={props.reportId}
        url={url}
        view={{
          report,
          mode,
          setMode: (value) => startTransition(() => setMode(value)),
          showOriginalTitles,
          setShowOriginalTitles: (value) => startTransition(() => setOriginal(value)),
        }}
        stored={props.stored === true}
        data={data}
        session={session}
        requestTurnstileToken={requestTurnstileToken}
      />
      {props.timings && <AnalysisProgressPanel timings={props.timings} warnings={warnings} />}
      <AnalysisWarningBanner warnings={warnings} />
      {props.verificationError && <ErrorAlert title="Verification failed">{props.verificationError}</ErrorAlert>}
      {mode !== "default" && <RawOutput key={mode} format={mode} {...props} session={session} />}
      <Activity mode={mode === "default" ? "visible" : "hidden"}>
        <MediaReportSections
          report={report}
          showOriginalTitles={showOriginalTitles}
          className="space-y-6 interactive-tracks"
        />
      </Activity>
    </div>
  )
}
