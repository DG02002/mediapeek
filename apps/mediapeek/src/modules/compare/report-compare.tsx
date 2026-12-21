import { ArrowDown01Icon, InformationCircleIcon, ArrowLeftRightIcon, ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { lazy, Suspense, useId, useMemo, useState } from "react"

import { ReportEmptyHeader } from "~/components/media-view/report-empty-header"
import { ReportHeading } from "~/components/media-view/report-header"
import { Alert, AlertTitle, AlertDescription } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import { Empty, EmptyTitle, EmptyDescription } from "~/components/ui/empty"
import { Icon } from "~/components/ui/icon"
import { RadioGroupPrimitive, RadioPrimitive } from "~/components/ui/radio-group"
import { SegmentedControl, SegmentedControlItem } from "~/components/ui/segmented-control"
import { Select, SelectPrimitive, SelectTrigger, SelectPopup, SelectItem, SelectValue } from "~/components/ui/select"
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
            className="flex max-w-full cursor-pointer items-center gap-2 text-inherit"
          >
            <span className="break-all">{name}</span>
            <Icon icon={ArrowDown01Icon} className="size-5 shrink-0" />
          </SelectPrimitive.Trigger>
        ) : (
          name
        )
      }
    />
  )
}
const hasOutput = (report: StoredReport | undefined, format: CompareOutputFormat) =>
  Boolean(report && report.outputs[format] !== undefined)
const pickCompareFormat = (
  beforeReport: StoredReport | undefined,
  afterReport: StoredReport | undefined
): CompareOutputFormat | null => {
  if (hasOutput(beforeReport, "json") && hasOutput(afterReport, "json")) return "json"
  if (hasOutput(beforeReport, "text") && hasOutput(afterReport, "text")) return "text"
  return null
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
  format: CompareOutputFormat | null
) => {
  if (!before || !after || !format) return undefined
  const beforeContent = before.outputs[format]
  const afterContent = after.outputs[format]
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
  resolvedFormat: CompareOutputFormat | null
) {
  return useMemo(
    () => buildCompareDiff(beforeReport, afterReport, resolvedFormat),
    [beforeReport, afterReport, resolvedFormat]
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
  const [settings, setSettings] = useState(defaults)
  const [isSwapped, setIsSwapped] = useState(false)
  const otherReports = reports.filter((report) => report.id !== baseReport.id)
  const itemIds = search.item
  const targetId = itemIds[1] ?? ""
  const formatParam = toCompareFormat(search.format ?? "")
  const targetReport = otherReports.find((report) => report.id === targetId)
  const beforeReport = isSwapped ? targetReport : baseReport
  const afterReport = isSwapped ? baseReport : targetReport
  const resolvedFormat = formatParam ?? pickCompareFormat(baseReport, targetReport)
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
  const diff = useReportDiff(beforeReport, afterReport, resolvedFormat)
  const selected = (
    <div className="grid min-w-0 content-start gap-1">
      <span className="text-sm text-muted-foreground">Selected report</span>
      <CompareHeading report={baseReport} />
    </div>
  )
  const choices = otherReports.map((report) => ({ value: report.id, label: report.filename }))
  const picker = (
    <div className="grid min-w-0 content-start gap-1">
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
            <SelectValue placeholder="Choose another report" />
          </SelectTrigger>
        )}
        <SelectPopup>
          {choices.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              <span className="break-all">{item.label}</span>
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
          Compare reports
        </h2>
        <Button type="button" variant="ghost" className="-ms-3" onClick={onClose}>
          <Icon icon={ArrowLeft01Icon} />
          Back
        </Button>
      </div>
      <div className="grid gap-4 sm:selection-columns sm:[&>div:last-child:not(:first-child)]:justify-items-end sm:[&>div:last-child:not(:first-child)]:text-right">
        {swapped ? picker : selected}
        {otherReports.length > 0 && (
          <>
            <div className={targetReport ? "flex justify-center sm:pt-5" : "hidden sm:block"}>
              {targetReport && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xl"
                  onClick={() => setIsSwapped(!isSwapped)}
                  aria-label="Swap compare sides"
                  title="Swap compare sides"
                >
                  <Icon icon={ArrowLeftRightIcon} className="size-6" />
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
            <EmptyTitle>Only one completed report</EmptyTitle>
            <EmptyDescription>
              Go back and analyze another media URL. You need two completed reports to compare them.
            </EmptyDescription>
          </ReportEmptyHeader>
        </Empty>
      )}
      {targetReport && !resolvedFormat && (
        <Alert variant="info">
          <Icon icon={InformationCircleIcon} />
          <AlertTitle>No matching report format</AlertTitle>
          <AlertDescription>Choose two reports that both include JSON, or two that both include text.</AlertDescription>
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
              <SegmentedControlItem
                key={id}
                render={
                  <RadioPrimitive.Root
                    value={id}
                    disabled={!hasOutput(beforeReport, id) || !hasOutput(afterReport, id)}
                  />
                }
              >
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
          <Icon icon={InformationCircleIcon} />
          <AlertTitle>Missing {formatLabel} output</AlertTitle>
          <AlertDescription>
            {missingReports.map((report) => (
              <p key={report.id} className="break-all">
                {report.filename} has no saved {formatLabel} output for {report.sourceUrl}.
              </p>
            ))}
            <p>Choose a format both reports have, or analyze the original media URL again.</p>
          </AlertDescription>
        </Alert>
      )}
      {diff && diff.oldFile.contents === diff.newFile.contents && (
        <Alert variant="info">
          <Icon icon={InformationCircleIcon} />
          <AlertTitle>Reports match</AlertTitle>
          <AlertDescription>The {formatLabel} output is identical in both reports.</AlertDescription>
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
