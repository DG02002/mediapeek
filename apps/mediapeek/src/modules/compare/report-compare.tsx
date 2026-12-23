import { useMediaQuery } from "@base-ui/react/unstable-use-media-query"
import { ArrowDown01Icon, InfoIcon, ArrowLeftRightIcon, ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { Link, useNavigate, useSearch } from "@tanstack/react-router"
import { lazy, Suspense, useId, useMemo, useState } from "react"

import { ActionIcon } from "~/components/action-icon"
import { ErrorAlert } from "~/components/error-alert"
import { ReportEmptyHeader } from "~/components/media-view/report-empty-header"
import { ReportHeading } from "~/components/media-view/report-header"
import { Alert, AlertTitle, AlertDescription } from "~/components/ui/alert"
import { Button, buttonVariants } from "~/components/ui/button"
import { Empty, EmptyContent, EmptyTitle, EmptyDescription } from "~/components/ui/empty"
import { Icon } from "~/components/ui/icon"
import { Select, SelectPrimitive, SelectTrigger, SelectPopup, SelectItem, SelectValue } from "~/components/ui/select"
import { Spinner } from "~/components/ui/spinner"
import { Tabs, TabsList, TabsPanel, TabsTab } from "~/components/ui/tabs"
import { useOutputDetail, selectOutput } from "~/features/settings/media-view-preference"
import type { StoredReport } from "~/modules/reports/report-storage"

import { defaults, DiffControls } from "./diff-controls"
import type { DiffPreferences, DiffSettings } from "./diff-controls"
import { useMissingOutput } from "./use-missing-output"

export type CompareOutputFormat = "json" | "text"
export interface CompareSearch {
  item: Array<string>
  format?: string
}

export function validateCompareSearch(search: { item?: unknown; format?: unknown }): CompareSearch {
  const { format, item } = search
  const validatedSearch: CompareSearch = {
    item:
      typeof item === "string"
        ? [item]
        : Array.isArray(item)
          ? item.filter((id): id is string => typeof id === "string").slice(0, 2)
          : [],
  }
  if (format === "text" || format === "json") {
    validatedSearch.format = format
  }
  return validatedSearch
}

const COMPARE_FORMATS: ReadonlyArray<{ readonly id: CompareOutputFormat; readonly label: string }> = [
  { id: "json", label: "JSON" },
  { id: "text", label: "Text" },
]
type SavedFile = Pick<StoredReport, "id" | "filename" | "outputs" | "sourceUrl" | "analyzedAt">
type CompareFile = Omit<SavedFile, "analyzedAt">

function CompareHeading({ report, editable = false }: { report: CompareFile; editable?: boolean }) {
  const name = report.filename
  const filename = (
    <span title={name} className="line-clamp-2 min-w-0 wrap-anywhere">
      {name}
    </span>
  )
  return (
    <ReportHeading
      as="h3"
      title={
        editable ? (
          <SelectPrimitive.Trigger
            aria-label="Compare with"
            aria-description={name}
            data-action-trigger=""
            className="-my-1 -ms-2 flex max-w-full cursor-pointer items-start gap-2 px-2 py-1 text-start text-inherit md:group-last/picker:-me-2 md:group-last/picker:ms-auto md:group-last/picker:text-end"
          >
            {filename}
            <ActionIcon icon={ArrowDown01Icon} className="mt-1 size-5 shrink-0 lg:mt-1.5" />
          </SelectPrimitive.Trigger>
        ) : (
          filename
        )
      }
    />
  )
}
const toCompareFormat = (value: unknown): CompareOutputFormat | null =>
  COMPARE_FORMATS.find((compareFormat) => compareFormat.id === value)?.id ?? null
const ReportDiff = lazy(() => import("./report-diff"))

const normalizeJsonOutput = (content: string) => {
  try {
    return JSON.stringify(JSON.parse(content), null, 2)
  } catch {
    return content
  }
}

const buildCompareDiff = (
  before: CompareFile | undefined,
  after: CompareFile | undefined,
  format: CompareOutputFormat,
  detail: "normal" | "full"
) => {
  if (!before || !after) return undefined
  const selected = selectOutput(format, detail)
  const beforeContent = before.outputs[selected]
  const afterContent = after.outputs[selected]
  if (beforeContent === undefined || afterContent === undefined) return undefined
  const file = (report: CompareFile, content: string) => ({
    name: report.filename + (format === "json" ? ".json" : ".txt"),
    contents: format === "json" ? normalizeJsonOutput(content) : content,
  })
  return { oldFile: file(before, beforeContent), newFile: file(after, afterContent) }
}

function useReportDiff(
  beforeReport: CompareFile | undefined,
  afterReport: CompareFile | undefined,
  resolvedFormat: CompareOutputFormat,
  detail: "normal" | "full"
) {
  return useMemo(
    () => buildCompareDiff(beforeReport, afterReport, resolvedFormat, detail),
    [beforeReport, afterReport, resolvedFormat, detail]
  )
}

function selectComparison<T extends CompareFile>(
  baseReport: T,
  reports: ReadonlyArray<T>,
  search: CompareSearch,
  detail: "normal" | "full"
) {
  const target = reports.find(({ id }) => id !== baseReport.id && id === search.item[1])
  const saved = COMPARE_FORMATS.find(({ id }) =>
    [baseReport, target].every((report) => report?.outputs[selectOutput(id, detail)] !== undefined)
  )
  return { target, format: toCompareFormat(search.format) ?? saved?.id ?? "json" }
}

interface ReportCompareProps {
  readonly baseReport: SavedFile
  readonly reports: ReadonlyArray<SavedFile>
  readonly onClose: () => void
  readonly requestTurnstileToken?: () => Promise<string | null>
}

export function ReportCompare({ baseReport, reports, onClose, requestTurnstileToken }: ReportCompareProps) {
  const search = useSearch({ from: "/app/compare" })
  const navigate = useNavigate({ from: "/app/compare" })
  const detail = useOutputDetail()
  const { target, format } = selectComparison(baseReport, reports, search, detail)
  const { files, error, retry } = useMissingOutput(
    target ? [baseReport, target] : [],
    selectOutput(format, detail),
    requestTurnstileToken
  )
  const complete = (report: SavedFile) => files.find((file) => file?.id === report.id) ?? report
  const changeTarget = (id: string) => {
    void navigate({
      search: (current) => ({ ...current, item: id ? [baseReport.id, id] : [baseReport.id] }),
      resetScroll: false,
    })
  }
  const changeFormat = (format: CompareOutputFormat | null) => {
    void navigate({ search: (current) => ({ ...current, format: format ?? undefined }), resetScroll: false })
  }
  return (
    <ComparisonView
      baseReport={complete(baseReport)}
      reports={reports.map(complete)}
      onClose={onClose}
      loadError={error}
      onRetry={retry}
      search={search}
      detail={detail}
      changeTarget={changeTarget}
      changeFormat={changeFormat}
    />
  )
}

interface ComparisonViewProps {
  readonly baseReport: CompareFile
  readonly reports: ReadonlyArray<CompareFile>
  onClose?: () => void
  loadError?: string
  onRetry?: () => void
  search: CompareSearch
  detail: "full" | "normal"
  changeTarget: (id: string) => void
  changeFormat: (format: CompareOutputFormat | null) => void
}

export function ComparisonView({
  baseReport,
  reports,
  onClose,
  loadError,
  onRetry,
  search,
  detail,
  changeTarget,
  changeFormat,
}: ComparisonViewProps) {
  const compareLabelId = useId()
  const compact = useMediaQuery("(width < 48rem)", {})
  const [preferences, setPreferences] = useState<DiffPreferences>({})
  const settings = useMemo<DiffSettings>(
    () => ({
      ...defaults,
      diffStyle: compact ? "unified" : "split",
      overflow: compact ? "wrap" : "scroll",
      ...preferences,
    }),
    [compact, preferences]
  )
  const [isSwapped, setIsSwapped] = useState(false)
  const otherReports = reports.filter((report) => report.id !== baseReport.id)
  const { target: targetReport, format: resolvedFormat } = selectComparison(baseReport, reports, search, detail)
  const beforeReport = isSwapped ? targetReport : baseReport
  const afterReport = isSwapped ? baseReport : targetReport
  const hasOutput = (report: CompareFile | undefined, format: CompareOutputFormat) =>
    report?.outputs[selectOutput(format, detail)] !== undefined
  const comparisons = {
    json: useReportDiff(beforeReport, afterReport, "json", detail),
    text: useReportDiff(beforeReport, afterReport, "text", detail),
  }
  const activeDiff = comparisons[resolvedFormat]
  const selected = (
    <div className="grid min-w-0 content-start gap-1">
      <span className="text-sm text-muted-foreground">Selected file</span>
      <CompareHeading report={baseReport} />
    </div>
  )
  const choices = otherReports.map((report) => ({ value: report.id, label: report.filename }))
  const picker = (
    <div className="group/picker grid min-w-0 grid-cols-1 content-start gap-1 md:[&>div]:w-full">
      <span className="text-sm text-muted-foreground">Compare with</span>
      <Select
        items={choices}
        value={targetReport?.id ?? null}
        onValueChange={(id) => {
          if (id) changeTarget(id)
        }}
      >
        {targetReport ? (
          <CompareHeading report={targetReport} editable />
        ) : (
          <SelectTrigger aria-label="Compare with">
            <SelectValue placeholder="Choose another file" />
          </SelectTrigger>
        )}
        <SelectPopup
          alignItemWithTrigger={false}
          className="w-(--anchor-width) min-w-60 max-w-(--available-width) sm:min-w-sm"
        >
          {choices.map((item) => (
            <SelectItem key={item.value} value={item.value} title={item.label}>
              <span className="line-clamp-2 wrap-anywhere">{item.label}</span>
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </div>
  )
  const swapped = isSwapped && targetReport !== undefined
  return (
    <section aria-labelledby={compareLabelId} className="space-y-4">
      <div>
        <h2 id={compareLabelId} className="sr-only">
          Compare
        </h2>
        {onClose && (
          <Button type="button" variant="ghost" className="-ms-3" onClick={onClose}>
            <Icon icon={ArrowLeft01Icon} />
            Back
          </Button>
        )}
      </div>
      <div className="grid gap-3 grid-cols-1 max-md:[&_h3]:text-base md:selection-columns md:gap-4 md:max-lg:[&_h3]:text-xl md:[&>div:last-child:not(:first-child)]:justify-items-end md:[&>div:last-child:not(:first-child)]:text-right">
        {swapped ? picker : selected}
        {otherReports.length > 0 && (
          <>
            <div
              className={
                targetReport
                  ? "flex justify-center max-md:col-start-2 max-md:row-span-2 max-md:items-center md:pt-5"
                  : "hidden md:block"
              }
            >
              {targetReport && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xl"
                  onClick={() => setIsSwapped(!isSwapped)}
                  aria-label="Swap compare sides"
                  title="Swap compare sides"
                >
                  <Icon icon={ArrowLeftRightIcon} className="size-6 max-md:rotate-90" />
                </Button>
              )}
            </div>
            {swapped ? selected : picker}
          </>
        )}
      </div>
      {otherReports.length === 0 && (
        <Empty>
          <ReportEmptyHeader>
            <EmptyTitle>Add another file to compare</EmptyTitle>
            <EmptyDescription>
              Compare needs two completed reports. Paste another media URL to analyze a second file.
            </EmptyDescription>
          </ReportEmptyHeader>
          <EmptyContent>
            <Link to="/app" hash="media-url" className={buttonVariants()}>
              Add file
            </Link>
          </EmptyContent>
        </Empty>
      )}
      {targetReport && (
        <Tabs value={resolvedFormat} onValueChange={(value) => changeFormat(toCompareFormat(String(value)))}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <TabsList className="max-sm:w-full" aria-label="Comparison format" activateOnFocus>
              {COMPARE_FORMATS.map(({ id, label }) => (
                <TabsTab key={id} value={id}>
                  {label}
                </TabsTab>
              ))}
            </TabsList>
            {activeDiff && activeDiff.oldFile.contents !== activeDiff.newFile.contents && (
              <DiffControls
                settings={settings}
                onChange={(patch) => setPreferences((current) => ({ ...current, ...patch }))}
              />
            )}
          </div>
          {COMPARE_FORMATS.map(({ id }) => {
            const diff = comparisons[id]
            const formatLabel = id === "json" ? "JSON" : "text"
            const missingReport = [baseReport, targetReport].find((report) => !hasOutput(report, id))
            return (
              <TabsPanel key={id} value={id} keepMounted>
                {id === resolvedFormat && missingReport && loadError === undefined && (
                  <Alert variant="info" role="status">
                    <Spinner />
                    <AlertTitle>Loading {formatLabel}…</AlertTitle>
                    <AlertDescription className="wrap-anywhere">
                      Reading the original link for {missingReport.filename} again to get this format.
                    </AlertDescription>
                  </Alert>
                )}
                {id === resolvedFormat && missingReport && loadError !== undefined && (
                  <div className="space-y-4">
                    <ErrorAlert title={`Could not load ${formatLabel} for ${missingReport.filename}`}>
                      {loadError}
                    </ErrorAlert>
                    <Button type="button" onClick={onRetry}>
                      Retry
                    </Button>
                  </div>
                )}
                {diff && diff.oldFile.contents === diff.newFile.contents && (
                  <Alert variant="info">
                    <Icon icon={InfoIcon} />
                    <AlertTitle>No differences</AlertTitle>
                    <AlertDescription>The {formatLabel} output is identical for both files.</AlertDescription>
                  </Alert>
                )}
                {diff && diff.oldFile.contents !== diff.newFile.contents && (
                  <Suspense fallback={null}>
                    <ReportDiff
                      key={JSON.stringify([beforeReport?.id, afterReport?.id, detail])}
                      {...diff}
                      settings={settings}
                    />
                  </Suspense>
                )}
              </TabsPanel>
            )
          })}
        </Tabs>
      )}
    </section>
  )
}
