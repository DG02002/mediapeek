import { ArrowDown01Icon, InfoIcon, ArrowLeftRightIcon, ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { lazy, Suspense, useId, useMemo, useState } from "react"

import { ActionIcon } from "~/components/action-icon"
import { ReportEmptyHeader } from "~/components/media-view/report-empty-header"
import { ReportHeading } from "~/components/media-view/report-header"
import { Alert, AlertTitle, AlertDescription } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import { Empty, EmptyTitle, EmptyDescription } from "~/components/ui/empty"
import { Icon } from "~/components/ui/icon"
import { RadioGroupPrimitive, RadioPrimitive } from "~/components/ui/radio-group"
import { SegmentedControl, SegmentedControlItem } from "~/components/ui/segmented-control"
import { Select, SelectPrimitive, SelectTrigger, SelectPopup, SelectItem, SelectValue } from "~/components/ui/select"
import { useOutputDetail, selectOutput } from "~/features/settings/media-view-preference"
import type { StoredReport } from "~/modules/reports/report-storage"

import { defaults, DiffControls } from "./diff-controls"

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
function CompareHeading({ report, editable = false }: { report: StoredReport; editable?: boolean }) {
  const name = report.filename
  return (
    <ReportHeading
      as="h3"
      title={
        editable ? (
          <SelectPrimitive.Trigger
            aria-label="Compare with"
            data-action-trigger=""
            className="flex max-w-full cursor-pointer items-start gap-2 text-start text-inherit md:group-last/picker:text-end"
          >
            <span className="wrap-anywhere">{name}</span>
            <ActionIcon icon={ArrowDown01Icon} className="mt-1 size-5 shrink-0 lg:mt-1.5" />
          </SelectPrimitive.Trigger>
        ) : (
          name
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
  before: StoredReport | undefined,
  after: StoredReport | undefined,
  format: CompareOutputFormat | null,
  detail: "normal" | "full"
) => {
  if (!before || !after || !format) return undefined
  const selected = selectOutput(format, detail)
  const beforeContent = before.outputs[selected]
  const afterContent = after.outputs[selected]
  if (beforeContent === undefined || afterContent === undefined) return undefined
  const file = (report: StoredReport, content: string) => ({
    name: report.filename + (format === "json" ? ".json" : ".txt"),
    contents: format === "json" ? normalizeJsonOutput(content) : content,
  })
  return { oldFile: file(before, beforeContent), newFile: file(after, afterContent) }
}

function useReportDiff(
  beforeReport: StoredReport | undefined,
  afterReport: StoredReport | undefined,
  resolvedFormat: CompareOutputFormat | null,
  detail: "normal" | "full"
) {
  return useMemo(
    () => buildCompareDiff(beforeReport, afterReport, resolvedFormat, detail),
    [beforeReport, afterReport, resolvedFormat, detail]
  )
}
interface ReportCompareProps {
  readonly baseReport: StoredReport
  readonly reports: ReadonlyArray<StoredReport>
  readonly onClose: () => void
}

export function ReportCompare({ baseReport, reports, onClose }: ReportCompareProps) {
  const compareLabelId = useId()
  const search = useSearch({ from: "/app/compare" })
  const navigate = useNavigate({ from: "/app/compare" })
  const [settings, setSettings] = useState<typeof defaults>(() =>
    typeof window !== "undefined" && window.matchMedia("(width < 48rem)").matches
      ? { ...defaults, diffStyle: "unified", overflow: "wrap" }
      : defaults
  )
  const [isSwapped, setIsSwapped] = useState(false)
  const otherReports = reports.filter((report) => report.id !== baseReport.id)
  const itemIds = search.item
  const targetId = itemIds[1] ?? ""
  const formatParam = toCompareFormat(search.format ?? "")
  const targetReport = otherReports.find((report) => report.id === targetId)
  const beforeReport = isSwapped ? targetReport : baseReport
  const afterReport = isSwapped ? baseReport : targetReport
  const detail = useOutputDetail()
  const hasOutput = (report: StoredReport | undefined, format: CompareOutputFormat) =>
    report?.outputs[selectOutput(format, detail)] !== undefined
  const common = (format: CompareOutputFormat) => hasOutput(baseReport, format) && hasOutput(targetReport, format)
  const resolvedFormat = formatParam ?? COMPARE_FORMATS.find(({ id }) => common(id))?.id ?? null
  const changeTarget = (id: string) => {
    void navigate({
      search: (current) => ({ ...current, item: id ? [baseReport.id, id] : [baseReport.id] }),
      resetScroll: false,
    })
  }
  const changeFormat = (format: CompareOutputFormat | null) => {
    void navigate({ search: (current) => ({ ...current, format: format ?? undefined }), resetScroll: false })
  }
  const missingReports = resolvedFormat
    ? [baseReport, ...(targetReport ? [targetReport] : [])].filter((report) => !hasOutput(report, resolvedFormat))
    : []
  const formatLabel = resolvedFormat === "json" ? "JSON" : "text"
  const diff = useReportDiff(beforeReport, afterReport, resolvedFormat, detail)
  const selected = (
    <div className="grid min-w-0 content-start gap-1">
      <span className="text-sm text-muted-foreground">Selected file</span>
      <CompareHeading report={baseReport} />
    </div>
  )
  const choices = otherReports.map((report) => ({ value: report.id, label: report.filename }))
  const picker = (
    <div className="group/picker grid min-w-0 content-start gap-1">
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
        <SelectPopup alignItemWithTrigger={false}>
          {choices.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              <span className="block max-w-60 wrap-anywhere sm:max-w-sm">{item.label}</span>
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
        <Button type="button" variant="ghost" className="-ms-3" onClick={onClose}>
          <Icon icon={ArrowLeft01Icon} />
          Back
        </Button>
      </div>
      <div className="grid gap-2 md:selection-columns md:gap-4 md:max-lg:[&_h3]:text-xl md:[&>div:last-child:not(:first-child)]:justify-items-end md:[&>div:last-child:not(:first-child)]:text-right">
        {swapped ? picker : selected}
        {otherReports.length > 0 && (
          <>
            <div className={targetReport ? "flex justify-center md:pt-5" : "hidden md:block"}>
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
              Go back and paste another media URL, then return here to compare the two files.
            </EmptyDescription>
          </ReportEmptyHeader>
        </Empty>
      )}
      {targetReport && !resolvedFormat && (
        <Alert variant="info">
          <Icon icon={InfoIcon} />
          <AlertTitle>No common format</AlertTitle>
          <AlertDescription>
            {detail === "normal"
              ? "Both files need normal JSON or normal text. Analyze them again or turn on full details in Settings."
              : "Choose two files that both have JSON output or both have text output."}
          </AlertDescription>
        </Alert>
      )}
      {targetReport && resolvedFormat && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            render={
              <RadioGroupPrimitive
                aria-label="Comparison format"
                value={resolvedFormat}
                onValueChange={(value) => changeFormat(toCompareFormat(String(value)))}
              />
            }
          >
            {COMPARE_FORMATS.map(({ id, label }) => (
              <SegmentedControlItem key={id} render={<RadioPrimitive.Root value={id} disabled={!common(id)} />}>
                {label}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          {diff && diff.oldFile.contents !== diff.newFile.contents && (
            <DiffControls settings={settings} onChange={setSettings} />
          )}
        </div>
      )}
      {targetReport && missingReports.length > 0 && (
        <Alert variant="info">
          <Icon icon={InfoIcon} />
          <AlertTitle>Missing {formatLabel} output</AlertTitle>
          <AlertDescription>
            {missingReports.map((report) => (
              <p key={report.id} className="wrap-anywhere">
                {report.filename} has no saved {detail === "normal" ? "normal " : ""}
                {formatLabel} output for {report.sourceUrl}.
              </p>
            ))}
            <p>
              {detail === "normal"
                ? "Analyze the file again or turn on full details in Settings."
                : "Choose a format available for both files, or analyze the original media URL again."}
            </p>
          </AlertDescription>
        </Alert>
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
          <ReportDiff {...diff} settings={settings} />
        </Suspense>
      )}
    </section>
  )
}
