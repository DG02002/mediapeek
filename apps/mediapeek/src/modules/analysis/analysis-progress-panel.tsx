import type { AnalyzeWarningCode } from "@mediapeek/shared/analyze-contract"
import { createContext, useContext, useCallback, useEffect, useId, useRef, useState } from "react"
import type { ComponentProps, ReactNode } from "react"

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
    detail: "MediaPeek opens your link and waits for the file’s server to answer.",
  },
  {
    id: "read",
    label: "Read file header",
    color: "analysis-read",
    detail: "MediaPeek reads the start of the file to find out what kind of file it is.",
  },
  {
    id: "inspect",
    label: "Analyze tracks",
    color: "analysis-inspect",
    detail: "MediaInfo looks up the codecs, duration and details of each track.",
  },
  {
    id: "seek",
    label: "Read more data",
    color: "analysis-seek",
    detail: "Some details are stored deeper in the file, so MediaInfo reads those parts too.",
  },
  {
    id: "report",
    label: "Get results",
    color: "analysis-report",
    detail: "MediaPeek sends the finished report to your browser.",
  },
] as const

interface PreviousSegment {
  id: string
  width: string
  stripes: string
}
const PreviousSegments = createContext<Map<string, PreviousSegment> | null>(null)

export function AnalysisMotion({ children }: { children: ReactNode }) {
  const [segments] = useState(() => new Map<string, PreviousSegment>())
  return <PreviousSegments value={segments}>{children}</PreviousSegments>
}

function duration(ms: number) {
  if (ms > 0 && ms < 1) return "<1 ms"
  return ms < 1000 ? String(Math.round(ms)) + " ms" : (ms / 1000).toFixed(2) + " s"
}

const elapsed = (ms: number) => (ms / 1000).toFixed(1) + " s"

// The total time is unknown, so the edge keeps slowing down and only a finished analysis fills the bar.
const runningEdge = (ms: number) => 92 * (1 - Math.exp(-ms / 4000))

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
  const [now, setNow] = useState(Date.now)
  const since = progress?.observedAt
  useEffect(() => {
    if (!since || done) return
    const timer = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(timer)
  }, [since, done])
  const measured = { ...(timings ?? progress?.timings) }
  if (!done && since) measured[current] = (measured[current] ?? 0) + Math.max(0, now - since)
  const total = Object.values(measured).reduce((sum, ms) => sum + ms, 0)
  const attempted = visible.filter(
    (step) => measured[step.id] !== undefined || step.id === failed || (!done && step.id === current)
  )
  if (!visible.length) return null
  const remaining = visible.filter((step) => !attempted.includes(step))
  const edge = done && !failed ? 100 : runningEdge(total)
  const active = done ? undefined : visible.find((step) => step.id === current)
  const message =
    progress &&
    (!stage ||
      stage === "source_range_unsupported" ||
      stage === "no_range_fallback_started" ||
      stage === "waiting_for_first_byte")
      ? progress.message
      : (active?.detail ?? "")
  return (
    <div className="w-full min-w-0">
      <SectionHeading title="Analysis info" className="text-xs font-medium tabular-nums sm:text-sm">
        {active && (
          <span role="status" className="sr-only">
            {active.label}
          </span>
        )}
        {total > 0 && <span className="text-muted-foreground">{done ? duration(total) : elapsed(total)}</span>}
      </SectionHeading>

      {!progress && !done ? (
        <div className="flex h-7 items-center sm:h-8">
          <Progress aria-label="Connecting to source" value={null} />
        </div>
      ) : (
        <div
          className="analysis-bar flex w-full overflow-hidden rounded-lg bg-muted"
          data-running={done ? undefined : ""}
          ref={bar}
          role="group"
          aria-label={failed ? "Analysis steps" : "Analysis time by checkpoint"}
        >
          {attempted.map((step) => {
            const ms = measured[step.id] ?? 0
            const warning =
              step.id === "read"
                ? warnings?.some((code) => code !== "format_generation_failed") || stage === "source_range_unsupported"
                : step.id === "report"
                  ? warnings?.includes("format_generation_failed")
                  : step.id === "connect" && stage === "no_range_fallback_started"

            return (
              <Segment
                key={step.id}
                step={step}
                open={openStep === step.id}
                setOpen={(next) => setOpenStep((previous) => (next ? step.id : previous === step.id ? null : previous))}
                ms={ms}
                width={(total ? ms / total : 1 / attempted.length) * edge}
                state={failed === step.id ? "failed" : warning ? "warning" : "normal"}
                active={step === active}
                detail={step === active ? message : step.detail}
              />
            )
          })}
          {remaining.length > 0 && (
            <StepTooltip
              className="min-w-0 flex-1"
              open={openStep === "remaining"}
              setOpen={(next) =>
                setOpenStep((previous) => (next ? "remaining" : previous === "remaining" ? null : previous))
              }
              label={failed ? "Not run" : "Still to come"}
              detail={remaining.map((step) => step.label).join(", ")}
            />
          )}
        </div>
      )}
    </div>
  )
}

function StepTooltip({
  open,
  setOpen,
  label,
  value,
  status,
  detail,
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "id"> & {
  open: boolean
  setOpen: (open: boolean) => void
  label: string
  value?: string
  status?: string
  detail: string
}) {
  const id = useId()
  return (
    <div className={className} {...props}>
      <Tooltip open={open} onOpenChange={setOpen} triggerId={id}>
        <TooltipTrigger
          id={id}
          type="button"
          delay={75}
          closeOnClick={false}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          aria-label={value ? label + ", " + value : label}
          aria-description={status || detail}
          className="flex h-7 w-full cursor-help items-center sm:h-8"
        >
          {children}
        </TooltipTrigger>
        <TooltipPopup>
          <span className="grid max-w-xs gap-1 py-1">
            <span className="flex items-center justify-between gap-4">
              <span className="font-medium">{label}</span>
              {value && <span className="tabular-nums">{value}</span>}
            </span>
            {status && <span>{status}</span>}
            <span className="text-muted-foreground">{detail}</span>
          </span>
        </TooltipPopup>
      </Tooltip>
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
  state: "normal" | "warning" | "failed"
  active: boolean
  detail: string
}) {
  const id = useId()
  const segments = useContext(PreviousSegments)
  const continueMotion = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element || !segments) return
      const previous = segments.get(step.id)
      if (previous && previous.id !== id) {
        element.style.setProperty("--previous-width", previous.width)
        element.style.setProperty("--previous-stripes", previous.stripes)
      }
      return () => {
        const fill = element.querySelector(".analysis-fill")
        segments.set(step.id, {
          id,
          width: element.style.getPropertyValue("--segment-width"),
          stripes: fill ? getComputedStyle(fill, "::before").opacity : "0",
        })
      }
    },
    [id, step.id, segments]
  )
  const value = active ? elapsed(ms) : duration(ms)

  return (
    <StepTooltip
      ref={continueMotion}
      style={{
        "--segment-width": String(width) + "%",
        "--segment-min":
          state === "failed" ? "7rem" : step.id === "report" && !active ? "10px" : String(Math.min(4, ms / 25)) + "px",
      }}
      className="analysis-segment w-(--segment-width) min-w-(--segment-min)"
      open={open}
      setOpen={setOpen}
      label={step.label}
      value={value}
      status={
        state === "failed" ? "Failed" : state === "warning" ? "Needs attention" : active ? "In progress" : undefined
      }
      detail={detail}
    >
      <span
        className={cn(
          "analysis-fill flex h-full w-full items-center justify-center gap-2 overflow-hidden whitespace-nowrap text-xs font-medium tabular-nums",
          state === "failed" ? "analysis-error" : state === "warning" ? "analysis-warning" : step.color,
          active && "analysis-running"
        )}
      >
        <span className="analysis-label">{step.label}</span>
        <span className="analysis-duration">{value}</span>
      </span>
    </StepTooltip>
  )
}
