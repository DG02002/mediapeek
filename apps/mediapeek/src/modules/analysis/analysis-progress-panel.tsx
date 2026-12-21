import type { AnalyzeWarningCode } from "@mediapeek/shared/analyze-contract"
import { useEffect, useId, useState } from "react"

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
  const done = timings !== undefined
  const stage = progress?.stage
  const current = stage ? checkpoint[stage] : "connect"
  const visible = steps.filter((step) =>
    done ? timings[step.id] !== undefined : step.id !== "seek" || current === "seek" || progress?.extraRead
  )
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
  const occupied = done ? 1 : (index + 1) / (visible.length + 1)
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
  if (!visible.length) return null
  return (
    <div className="w-full min-w-0">
      <SectionHeading title="Analysis info" className="text-xs tabular-nums sm:text-sm">
        {!done && (
          <span role="status" className="sr-only">
            {active.label}
          </span>
        )}
        {total > 0 && <span className="text-muted-foreground">{duration(total)}</span>}
      </SectionHeading>
      {total > 0 ? (
        <div
          className="flex w-full overflow-hidden rounded-lg bg-muted"
          role="group"
          aria-label="Analysis time by checkpoint"
        >
          {visible.map((step, i) => {
            const ms = measured[step.id] ?? 0
            const warning =
              step.id === "read"
                ? warnings?.some((code) => code !== "format_generation_failed") || stage === "source_range_unsupported"
                : step.id === "report"
                  ? warnings?.includes("format_generation_failed")
                  : step.id === "connect" && stage === "no_range_fallback_started"

            return ms > 0 ? (
              <Segment
                key={step.id}
                step={step}
                ms={ms}
                width={(ms / total) * occupied * 100}
                state={failed === step.id ? "failed" : warning ? "warning" : "normal"}
                active={i === index}
                detail={i === index ? message : step.detail}
              />
            ) : null
          })}
        </div>
      ) : (
        <Progress aria-label="Connecting to source" value={null} />
      )}
    </div>
  )
}
function Segment({
  step,
  ms,
  width,
  state,
  active,
  detail,
}: {
  step: (typeof steps)[number]
  ms: number
  width: number
  state: "normal" | "warning" | "failed"
  active: boolean
  detail: string
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const label = state === "failed" ? "Failed" : state === "warning" ? "Needs attention" : active ? "In progress" : ""

  return (
    <div style={{ "--segment-width": String(width) + "%" }} className="analysis-segment w-(--segment-width)">
      <Tooltip open={open} onOpenChange={setOpen} triggerId={id}>
        <TooltipTrigger
          id={id}
          type="button"
          delay={75}
          closeOnClick={false}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          aria-label={step.label + ", " + duration(ms)}
          aria-description={label || detail}
          className="flex h-7 w-full cursor-help items-center sm:h-8"
        >
          <span
            className={cn(
              "flex h-full w-full items-center justify-center gap-2 overflow-hidden whitespace-nowrap text-xs",
              state === "failed" ? "analysis-error" : state === "warning" ? "analysis-warning" : step.color,
              active && "analysis-running"
            )}
          >
            <span className="analysis-label">{step.label}</span>
            <span className="analysis-duration">{duration(ms)}</span>
          </span>
        </TooltipTrigger>
        <TooltipPopup>
          <span className="grid max-w-xs gap-1 py-1">
            <span className="flex items-center justify-between gap-4">
              <span className="font-medium">{step.label}</span>
              <span className="tabular-nums">{duration(ms)}</span>
            </span>
            {label && <span>{label}</span>}
            <span className="text-muted-foreground">{detail}</span>
          </span>
        </TooltipPopup>
      </Tooltip>
    </div>
  )
}
