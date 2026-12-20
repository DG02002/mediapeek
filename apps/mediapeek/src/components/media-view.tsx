"use client"

import { ArrowExpandIcon, ArrowShrink02Icon } from "@hugeicons/core-free-icons"
import type { AnalyzeWarningCode } from "@mediapeek/shared/analyze-contract"
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react"

import { Button } from "~/components/ui/button"
import { Icon } from "~/components/ui/icon"
import { Skeleton } from "~/components/ui/skeleton"
import { clientLog } from "~/lib/client-logger"
import { cn } from "~/lib/utils"
import { startNativeViewTransition } from "~/lib/view-transition"
import { createBrowserAnalysisSessionForOutputs } from "~/modules/analysis/analysis-session"
import type { AnalysisSession } from "~/modules/analysis/analysis-session"
import { parseMediaReport } from "~/modules/reports/media-report"

import { AnalysisWarningBanner } from "./media-view/analysis-warning-banner"
import { MediaHeader } from "./media-view/media-header"
import { MediaReportExport } from "./media-view/media-report-export"
import { MediaReportSections } from "./media-view/media-report-sections"
import { useMediaPngExport } from "./media-view/use-media-png-export"

export type MediaViewData = Partial<Record<string, string>>

interface MediaViewProps {
  data: MediaViewData
  url: string
  warnings?: ReadonlyArray<AnalyzeWarningCode>
  session?: Pick<AnalysisSession, "output">
  requestTurnstileToken?: () => Promise<string | null>
  allowLazyTextOutput?: boolean
}

const useParsedMediaReport = (data: MediaViewData, url: string) => {
  const parsedReport = useMemo(
    () => parseMediaReport({ json: data.json ?? "", sourceUrl: url }),
    [data.json, url]
  )

  useEffect(() => {
    if (!parsedReport.ok) {
      clientLog.error({
        event: "media_report_json_parse_failed",
        error: parsedReport.error.message,
      })
    }
  }, [parsedReport])

  return parsedReport
}

const useTextViewMode = () => {
  const [isTextView, setIsTextView] = useState(false)
  const viewModeRef = useRef<"text" | "structured">("structured")

  const updateTextView = useCallback((value: boolean) => {
    viewModeRef.current = value ? "text" : "structured"
    setIsTextView(value)
  }, [])

  return { isTextView, updateTextView, viewModeRef }
}

const useLazyTextOutput = (options: {
  enabled: boolean
  hasExistingText: boolean
  data: MediaViewData
  requestTurnstileToken?: () => Promise<string | null>
  session: Pick<AnalysisSession, "output">
}) => {
  const reportIdentity = useMemo(
    () => ({ session: options.session, data: options.data }),
    [options.data, options.session]
  )

  const [textOutputState, setTextOutputState] = useState<{
    reportIdentity: typeof reportIdentity
    fetchedText: string | null
    error: string | null
  }>(() => ({
    reportIdentity,
    fetchedText: null,
    error: null,
  }))

  const currentTextOutputState =
    textOutputState.reportIdentity === reportIdentity ? textOutputState : null

  const fetchedText = currentTextOutputState?.fetchedText ?? null

  const textLoadError =
    options.enabled && !options.hasExistingText && fetchedText === null
      ? (currentTextOutputState?.error ?? null)
      : null

  useEffect(() => {
    if (
      !options.enabled ||
      options.hasExistingText ||
      fetchedText !== null ||
      textLoadError !== null
    ) {
      return undefined
    }

    const lifetime = new AbortController()
    void (async () => {
      try {
        const text = await reportIdentity.session.output(
          "text",
          options.requestTurnstileToken
        )

        if (!lifetime.signal.aborted) {
          setTextOutputState({
            reportIdentity,
            fetchedText: text,
            error: null,
          })
        }
      } catch (error) {
        if (!lifetime.signal.aborted) {
          clientLog.error({
            event: "media_text_output_load_failed",
            error: error instanceof Error ? error.message : String(error),
          })
          setTextOutputState({
            reportIdentity,
            fetchedText: null,
            error: "Unable to load the text output. Try again.",
          })
        }
      }
    })()

    return () => {
      lifetime.abort()
    }
  }, [
    fetchedText,
    options.enabled,
    options.hasExistingText,
    options.requestTurnstileToken,
    reportIdentity,
    textLoadError,
  ])

  const retryTextLoad = useCallback(() => {
    setTextOutputState({
      reportIdentity,
      fetchedText: null,
      error: null,
    })
  }, [reportIdentity])

  const isTextLoading =
    options.enabled &&
    !options.hasExistingText &&
    fetchedText === null &&
    textLoadError === null

  return { fetchedText, isTextLoading, retryTextLoad, textLoadError }
}

const renderTextOutput = (options: {
  text: string
  isLoading: boolean
  error: string | null
  isFullScreen: boolean
  onRetry: () => void
}) => {
  if (options.isLoading) {
    return (
      <div
        key="loading"

        className="absolute inset-0 z-10 p-4"
      >
        <div className="space-y-3">
          <Skeleton className="h-4 w-32  " />
          <Skeleton className="h-4 w-48  " />
          <div className="space-y-2 pt-4">
            <Skeleton className="h-3 w-3/4  " />
            <Skeleton className="h-3 w-1/2  " />
            <Skeleton className="h-3 w-full  " />
            <Skeleton className="h-3 w-5/6  " />
            <Skeleton className="h-3 w-2/3  " />
          </div>
          <div className="space-y-2 pt-4">
            <Skeleton className="h-3 w-full  " />
            <Skeleton className="h-3 w-4/5  " />
            <Skeleton className="h-3 w-3/4  " />
          </div>
        </div>
      </div>
    )
  }

  if (options.error) {
    return (
      <div
        key="text-error"
        role="alert"
        className="flex min-h-50 flex-col items-start justify-center gap-3 p-4"
      >
        <p className="text-destructive text-sm">{options.error}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={options.onRetry}
        >
          Retry
        </Button>
      </div>
    )
  }

  return (
    <pre
      key={`text-content-${options.isFullScreen ? "full" : "normal"}`}
      className={cn(
        "overflow-x-auto p-4 font-mono text-xs leading-relaxed whitespace-pre sm:text-base sm:whitespace-pre-wrap",
        options.isFullScreen
          ? "viewport-panel max-w-none"
          : "viewport-limit sm:max-w-none"
      )}
    >
      {options.text || "No text data available."}
    </pre>
  )
}

export const MediaView = memo(function MediaView({
  data,
  url,
  warnings,
  session: providedSession,
  requestTurnstileToken,
  allowLazyTextOutput = true,
}: MediaViewProps) {
  const { isTextView, updateTextView, viewModeRef } = useTextViewMode()
  const [showOriginalTitles, setShowOriginalTitles] = useState(false)
  const [isFullScreen, setIsFullScreen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const [_isPending, startTransition] = useTransition()

  const fallback = useMemo(
    () =>
      providedSession
        ? undefined
        : createBrowserAnalysisSessionForOutputs({ url, outputs: data }),
    [data, providedSession, url]
  )

  useEffect(() => () => fallback?.cancel(), [fallback])
  const session = providedSession ?? fallback
  if (!session) {
    throw new Error("Missing analysis session")
  }
  const { fetchedText, isTextLoading, retryTextLoad, textLoadError } =
    useLazyTextOutput({
      enabled: allowLazyTextOutput && isTextView,
      hasExistingText: data.text !== undefined,
      data,
      requestTurnstileToken,
      session,
    })

  const handleSetIsTextView = useCallback(
    (val: boolean) => {
      startNativeViewTransition(
        () => updateTextView(val),
        () => startTransition(() => updateTextView(val))
      )
    },
    [startTransition, updateTextView]
  )

  const handleSetShowOriginalTitles = useCallback(
    (val: boolean) => {
      startNativeViewTransition(
        () => {
          setShowOriginalTitles(val)
        },
        () => {
          startTransition(() => {
            setShowOriginalTitles(val)
          })
        }
      )
    },
    [startTransition]
  )

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isFullScreen) {
        setIsFullScreen(false)
      }
    }

    window.addEventListener("keydown", handleKeyDown)

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [isFullScreen])

  useEffect(() => {
    if (!containerRef.current) {
      return
    }

    const activeViewMode = isTextView ? "text" : "structured"

    if (viewModeRef.current !== activeViewMode) {
      return
    }

    const { top } = containerRef.current.getBoundingClientRect()
    const scrollTop = window.scrollY || document.documentElement.scrollTop
    const absoluteTop = top + scrollTop

    if (scrollTop > absoluteTop) {
      window.scrollTo({ top: absoluteTop, behavior: "instant" })
    }
  }, [isTextView, viewModeRef])

  const parsedReport = useParsedMediaReport(data, url)

  const fullData = useMemo(() => {
    return {
      ...data,
      text: (data.text !== "" ? data.text : undefined) ?? fetchedText ?? "",
    }
  }, [data, fetchedText])

  const { handleExportPng, isExportingPng, mediaReportExportRef, exportTheme } =
    useMediaPngExport(
      parsedReport.ok ? parsedReport.report.file.displayName : "Unknown"
    )

  if (!parsedReport.ok) {
    return (
      <div
        role="alert"
        className="text-destructive rounded-lg border border-destructive/25 bg-destructive/10 p-4  "
      >
        <p className="font-medium">Analysis Error</p>
        <p className="text-sm">
          Unable to read this Media Report. Try analyzing the URL again.
        </p>
        <p className="mt-1 text-sm">{parsedReport.error.message}</p>
        <pre className="mt-2 overflow-x-auto text-xs whitespace-pre-wrap opacity-70">
          {!(data["@ref"] ?? "").endsWith(".json") && "No JSON data"}
        </pre>
      </div>
    )
  }

  const { report } = parsedReport

  return (
    <div
      ref={containerRef}
      className="animate-in fade-in mx-auto w-full max-w-5xl space-y-6 pb-20"
    >
      <AnalysisWarningBanner warnings={warnings} />
      {report.container && (
        <MediaHeader
          url={url}
          report={report}
          isTextView={isTextView}
          setIsTextView={handleSetIsTextView}
          showOriginalTitles={showOriginalTitles}
          setShowOriginalTitles={handleSetShowOriginalTitles}
          rawData={fullData}
          session={session}
          requestTurnstileToken={requestTurnstileToken}
          onExportPng={handleExportPng}
          isExportingPng={isExportingPng}
        />
      )}

      {isTextView ? (
        <div className="animate-in fade-in duration-300">
          <div
            className={cn(
              "bg-muted/30 border-border/50 overflow-hidden border transition-colors",
              isFullScreen
                ? "bg-background fixed inset-0 z-50 h-screen w-screen"
                : "rounded-lg"
            )}
          >
            <div className="bg-muted/50 border-border/50 flex items-center justify-between border-b px-4 py-2">
              <span className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                TEXT Output
              </span>
              <Button
                variant="ghost"
                size="sm"
                className=" h-6  "
                onClick={() => {
                  startNativeViewTransition(() => {
                    setIsFullScreen(!isFullScreen)
                  })
                }}
                title={isFullScreen ? "Exit Full Screen (Esc)" : "Full Screen"}
              >
                <Icon
                  icon={ArrowExpandIcon}
                  altIcon={ArrowShrink02Icon}
                  showAlt={isFullScreen}
                  size={14}
                  className="mr-1.5 "
                />
                {isFullScreen ? "Minimize" : "Maximize"}
              </Button>
            </div>
            <div className="relative min-h-50">
              {renderTextOutput({
                text: fullData.text,
                isLoading: isTextLoading,
                error: textLoadError,
                isFullScreen,
                onRetry: retryTextLoad,
              })}
            </div>
          </div>
        </div>
      ) : (
        <MediaReportSections
          report={report}
          showOriginalTitles={showOriginalTitles}
          className="animate-in fade-in space-y-6 duration-300"
        />
      )}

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
})
