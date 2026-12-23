import type { AnalyzeWarningCode } from "@mediapeek/shared/analyze-contract"
import { createContext, useContext, useCallback, useEffect, useId, useRef, useState } from "react"
import type { ReactNode } from "react"

import { SectionHeading } from "~/components/section-heading"
import { Progress } from "~/components/ui/progress"
import { Tooltip, TooltipTrigger, TooltipPopup } from "~/components/ui/tooltip"
import { cn } from "~/lib/utils"

import type { AnalysisProgress } from "./analysis-session"
import { checkpoint } from "./analysis-timing"
import type { Timings } from "./analysis-timing"
const steps = [
  {
    id: "connect",
    label: "Connect to source",
    color: "analysis-connect",
    detail: "Check the URL and wait for the server to respond.",
  },
  {
    id: "read",
    label: "Read file header",
    color: "analysis-read",
    detail: "Read the opening bytes to identify the media format.",
  },
  {
    id: "inspect",
    label: "Analyze tracks",
    color: "analysis-inspect",
    detail: "MediaInfo checks codecs, duration and track details.",
  },
  {
    id: "seek",
    label: "Read more data",
    color: "analysis-seek",
    detail: "MediaInfo requested another part of the file to check the track details.",
  },
  { id: "report", label: "Prepare metadata", color: "analysis-report", detail: "Organize the file and track details." },
] as const

const SegmentWidths = createContext<Map<string, { id: string; width: string }> | null>(null)

export function AnalysisMotion({ children }: { children: ReactNode }) {
  const [widths] = useState(() => new Map<string, { id: string; width: string }>())
  return <SegmentWidths value={widths}>{children}</SegmentWidths>
}

function duration(ms: number) {
  if (ms > 0 && ms < 1) return "<1 ms"
  return ms < 1000 ? String(Math.round(ms)) + " ms" : (ms / 1000).toFixed(2) + " s"
}

export function AnalysisProgressPanel({
  progress,
  timings,
  warnings,
  failed,
}: {
  progress?: AnalysisProgress
  warnings?: ReadonlyArray<AnalyzeWarningCode>
  failed?: keyof Timings
  timings?: Timings
}) {
  const [openStep, setOpenStep] = useState<string | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!openStep) return
    function dismiss(event: PointerEvent) {
      if (bar.current && !event.composedPath().includes(bar.current)) setOpenStep(null)
    }
    document.addEventListener("pointerdown", dismiss)
    return () => document.removeEventListener("pointerdown", dismiss)
  }, [openStep])
  const done = timings !== undefined
  const stage = progress?.stage
  const current = stage ? checkpoint[stage] : "connect"
  const visible = steps.filter((step) => {
    if (done && !failed) return timings[step.id] !== undefined
    return (
      step.id !== "seek" ||
      current === "seek" ||
      progress?.extraRead ||
      timings?.seek !== undefined ||
      failed === "seek"
    )
  })
  const index = done ? visible.length : visible.findIndex((step) => step.id === current)
  const [now, setNow] = useState(Date.now)
  const since = progress?.observedAt
  useEffect(() => {
    if (!since || done) return
    const timer = window.setInterval(() => setNow(Date.now()), 200)
    return () => window.clearInterval(timer)
  }, [since, done])
  const measured = { ...(timings ?? progress?.timings) }
  if (!done && since) measured[current] = (measured[current] ?? 0) + Math.max(0, now - since)
  const total = Object.values(measured).reduce((sum, ms) => sum + ms, 0)
  const attempted = visible.filter(
    (step) => measured[step.id] !== undefined || step.id === failed || (!done && step.id === current)
  )
  if (!visible.length) return null
  const slot = 100 / visible.length
  const completed = attempted.filter((step) => done || step.id !== current)
  const completedTime = completed.reduce((sum, step) => sum + (measured[step.id] ?? 0), 0)
  const active = visible[index]
  const message =
    progress &&
    (!stage ||
      stage === "source_range_unsupported" ||
      stage === "no_range_fallback_started" ||
      stage === "waiting_for_first_byte")
      ? progress.message
      : done
        ? ""
        : active.detail
  return (
    <div className="w-full min-w-0">
      <SectionHeading title="Analysis info" className="text-xs font-medium tabular-nums sm:text-sm">
        {!done && (
          <span role="status" className="sr-only">
            {active.label}
          </span>
        )}
        {total > 0 && <span className="text-muted-foreground">{duration(total)}</span>}
      </SectionHeading>

      {!progress && !done ? (
        <div className="flex h-7 items-center sm:h-8">
          <Progress aria-label="Connecting to source" value={null} />
        </div>
      ) : (
        <div
          className="flex w-full overflow-hidden rounded-lg bg-muted"
          ref={bar}
          role="group"
          aria-label={failed ? "Analysis steps" : "Analysis time by checkpoint"}
        >
          {visible.map((step, i) => {
            const ms = measured[step.id] ?? 0
            const warning =
              step.id === "read"
                ? warnings?.some((code) => code !== "format_generation_failed") || stage === "source_range_unsupported"
                : step.id === "report"
                  ? warnings?.includes("format_generation_failed")
                  : step.id === "connect" && stage === "no_range_fallback_started"

            const empty = !attempted.includes(step)
            const width =
              empty || i === index || !completedTime ? slot : (ms / completedTime) * (completed.length * slot)
            return (
              <Segment
                key={step.id}
                step={step}
                open={openStep === step.id}
                setOpen={(next) => setOpenStep((previous) => (next ? step.id : previous === step.id ? null : previous))}
                ms={ms}
                width={width}
                state={
                  empty
                    ? failed
                      ? "not-run"
                      : "pending"
                    : failed === step.id
                      ? "failed"
                      : warning
                        ? "warning"
                        : "normal"
                }
                active={i === index}
                detail={i === index ? message : step.detail}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
function Segment({
  open,
  setOpen,
  step,
  ms,
  width,
  state,
  active,
  detail,
}: {
  open: boolean
  setOpen: (open: boolean) => void
  step: (typeof steps)[number]
  ms: number
  width: number
  state: "normal" | "warning" | "failed" | "pending" | "not-run"
  active: boolean
  detail: string
}) {
  const id = useId()
  const widths = useContext(SegmentWidths)
  const restoreWidth = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element || !widths) return
      const previous = widths.get(step.id)
      if (previous && previous.id !== id) element.style.setProperty("--previous-width", previous.width)
      return () => {
        widths.set(step.id, { id, width: element.style.getPropertyValue("--segment-width") })
      }
    },
    [id, step.id, widths]
  )
  const empty = state === "pending" || state === "not-run"
  const value = empty ? (state === "pending" ? "Pending" : "Not run") : active && !ms ? "In progress" : duration(ms)
  const label = state === "failed" ? "Failed" : state === "warning" ? "Needs attention" : active ? "In progress" : ""

  return (
    <div
      ref={restoreWidth}
      style={{ "--segment-width": String(width) + "%" }}
      className={cn(
        "analysis-segment w-(--segment-width)",
        state === "failed" && "min-w-6",
        active && step.id === "seek" && "analysis-extra-read"
      )}
    >
      <Tooltip open={open} onOpenChange={setOpen} triggerId={id}>
        <TooltipTrigger
          id={id}
          type="button"
          delay={75}
          closeOnClick={false}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          aria-label={step.label + ", " + value}
          aria-description={label || detail}
          className="flex h-7 w-full cursor-help items-center sm:h-8"
        >
          <span
            className={cn(
              "flex h-full w-full items-center justify-center gap-2 overflow-hidden whitespace-nowrap text-xs font-medium tabular-nums",
              empty
                ? "analysis-empty"
                : state === "failed"
                  ? "analysis-error"
                  : state === "warning"
                    ? "analysis-warning"
                    : step.color,
              active && "analysis-running"
            )}
          >
            {!empty && (
              <>
                <span className="analysis-label">{step.label}</span>
                <span className="analysis-duration">{active && !ms ? "…" : value}</span>
              </>
            )}
          </span>
        </TooltipTrigger>
        <TooltipPopup>
          <span className="grid max-w-xs gap-1 py-1">
            <span className="flex items-center justify-between gap-4">
              <span className="font-medium">{step.label}</span>
              <span className="tabular-nums">{value}</span>
            </span>
            {label && <span>{label}</span>}
            <span className="text-muted-foreground">{detail}</span>
          </span>
        </TooltipPopup>
      </Tooltip>
    </div>
  )
}
