import { ArrowLeftRightIcon, Cancel01Icon } from "@hugeicons/core-free-icons"
import { collapseDiffLines, diffLines, toSideBySideDiffRows } from "@mediapeek/shared/diff"
import type { CollapsedDiffRow, LineDiffRow, LineDiffRowKind } from "@mediapeek/shared/diff"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { useId, useMemo, useState } from "react"

import { Button } from "~/components/ui/button"
import { Icon } from "~/components/ui/icon"
import { Select, SelectTrigger, SelectPopup, SelectItem, SelectValue } from "~/components/ui/select"
import { cn } from "~/lib/utils"
import type { StoredReport } from "~/modules/reports/report-storage"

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
const reportOptionLabel = (report: StoredReport) => `${report.filename} · ${report.analyzedAt}`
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
interface CompareDiffSummary {
  readonly rows: ReadonlyArray<CollapsedDiffRow>
  readonly addedCount: number
  readonly removedCount: number
  readonly changedCount: number
  readonly beforeLabel: string
  readonly afterLabel: string
}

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
): CompareDiffSummary | undefined => {
  if (!before || !after || !format) return undefined
  const beforeContent = before.outputs[format]
  const afterContent = after.outputs[format]
  if (beforeContent === undefined || afterContent === undefined) return undefined
  const rows = diffLines(
    format === "json" ? normalizeJsonOutput(beforeContent) : beforeContent,
    format === "json" ? normalizeJsonOutput(afterContent) : afterContent
  )
  return {
    rows: collapseDiffLines(rows),
    addedCount: rows.filter((row) => row.kind === "added").length,
    removedCount: rows.filter((row) => row.kind === "removed").length,
    changedCount: rows.filter((row) => row.kind !== "context").length,
    beforeLabel: reportOptionLabel(before),
    afterLabel: reportOptionLabel(after),
  }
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
  "use memo"
  const compareLabelId = useId()
  const search = useSearch({ from: "/app/compare" })
  const navigate = useNavigate({ from: "/app/compare" })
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
  const sideLabels = isSwapped
    ? { before: "the selected report", after: "this report" }
    : { before: "this report", after: "the selected report" }
  const missingFormatSides = resolvedFormat
    ? [
        !hasOutput(beforeReport, resolvedFormat) ? sideLabels.before : null,
        !hasOutput(afterReport, resolvedFormat) ? sideLabels.after : null,
      ].filter((side) => side !== null)
    : []
  const diff = useReportDiff(beforeReport, afterReport, resolvedFormat)
  const sideBySideItems = diff
    ? toSideBySideDiffRows(diff.rows).map((row, index) => ({
        row,
        key: `${String(index)}-${row.kind}-${row.before?.text ?? row.after?.text ?? String(row.hiddenCount ?? "")}`,
      }))
    : []
  function selector(label: string, fixed: boolean) {
    const choices = (fixed ? [baseReport] : otherReports).map((report) => ({
      value: report.id,
      label: reportOptionLabel(report),
    }))
    if (!fixed) choices.unshift({ value: "", label: "Choose a report" })
    return (
      <div className="grid min-w-0 gap-2 text-sm font-medium">
        <span>{label}</span>
        <Select
          items={choices}
          value={fixed ? baseReport.id : (targetReport?.id ?? "")}
          disabled={fixed}
          onValueChange={(id) => {
            if (!fixed) changeTarget(id ?? "")
          }}
        >
          <SelectTrigger aria-label={label}>
            <SelectValue />
          </SelectTrigger>
          <SelectPopup>
            {choices.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </div>
    )
  }
  return (
    <section aria-labelledby={compareLabelId} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={compareLabelId} className="text-lg font-semibold">
          Compare reports
        </h2>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          <Icon icon={Cancel01Icon} size={16} />
          Close compare
        </Button>
      </div>
      <div className="bg-card grid gap-4 rounded-2xl border p-5 sm:selection-columns">
        {selector("Before", !isSwapped)}
        <div className="flex items-end justify-center pb-1">
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={!targetReport}
            onClick={() => setIsSwapped(!isSwapped)}
            aria-label="Swap compare sides"
            title="Swap compare sides"
          >
            <Icon icon={ArrowLeftRightIcon} size={16} />
          </Button>
        </div>
        {selector("After", isSwapped)}
      </div>
      {otherReports.length === 0 && (
        <p className="bg-card text-muted-foreground rounded-2xl border p-5 text-sm">
          Save another report to compare against this one.
        </p>
      )}
      {targetReport && resolvedFormat && (
        <div className="flex gap-2" role="group" aria-label="Comparison format">
          {COMPARE_FORMATS.map(({ id, label }) => (
            <Button
              key={id}
              aria-pressed={resolvedFormat === id}
              variant={resolvedFormat === id ? "default" : "outline"}
              disabled={!hasOutput(beforeReport, id) || !hasOutput(afterReport, id)}
              onClick={() => changeFormat(id)}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      {targetReport && missingFormatSides.length > 0 && (
        <p className="bg-card text-muted-foreground rounded-2xl border p-5 text-sm">
          {missingFormatSides.join(" and ")} has no {resolvedFormat} output to compare. Export the report with{" "}
          {resolvedFormat?.toUpperCase()} included and save it again.
        </p>
      )}
      {diff && diff.changedCount === 0 && (
        <p className="bg-card text-muted-foreground rounded-2xl border p-5 text-sm">
          The {resolvedFormat?.toUpperCase()} output is identical in both reports.
        </p>
      )}
      {diff && diff.changedCount > 0 && (
        <div className="bg-card overflow-hidden rounded-2xl border">
          <div className="text-muted-foreground flex items-center justify-between gap-3 border-b px-4 py-2.5 text-xs">
            <span className="font-medium">
              {diff.beforeLabel} → {diff.afterLabel}
            </span>
            <span className="flex shrink-0 items-center gap-2 font-mono">
              <span className="text-success">+{String(diff.addedCount)}</span>
              <span className="text-destructive">−{String(diff.removedCount)}</span>
            </span>
          </div>
          <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent scrollbar-gutter-stable tab-4 tabular-nums">
            <div className="min-w-168">
              <div className="grid grid-cols-2 divide-x border-b px-3 py-2 text-xs font-medium text-muted-foreground">
                <span className="min-w-0 truncate" title={diff.beforeLabel}>
                  Before · {diff.beforeLabel}
                </span>
                <span className="min-w-0 truncate" title={diff.afterLabel}>
                  After · {diff.afterLabel}
                </span>
              </div>
              <ol aria-label="Side-by-side report diff" className="font-mono text-xs leading-5">
                {sideBySideItems.map((item) => (
                  <SideBySideDiffRow key={item.key} row={item.row} />
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

const rowStyles: Record<LineDiffRowKind, string> = { context: "", added: "bg-emerald-500/10", removed: "bg-red-500/10" }
const rowSigns: Record<LineDiffRowKind, string> = { context: "", added: "+", removed: "−" }
function SideBySideDiffRow({ row }: { row: ReturnType<typeof toSideBySideDiffRows>[number] }) {
  if (row.kind === "gap") {
    return (
      <li
        className="text-muted-foreground/70 select-none border-b px-3 py-1 text-center"
        aria-label={`${String(row.hiddenCount)} unchanged lines hidden`}
      >
        ⋯ {String(row.hiddenCount)} unchanged lines
      </li>
    )
  }
  return (
    <li className="grid grid-cols-2 divide-x diff-row">
      <SideBySideDiffCell row={row.before} side="before" />
      <SideBySideDiffCell row={row.after} side="after" />
    </li>
  )
}

function SideBySideDiffCell({ row, side }: { row: LineDiffRow | null; side: "before" | "after" }) {
  if (!row) return <span className="min-h-5 min-w-0 px-2" aria-hidden />
  const lineNumber = side === "before" ? row.beforeNumber : row.afterNumber
  return (
    <span className={cn("grid min-w-0 line-columns gap-2 px-2", rowStyles[row.kind])}>
      <span className="text-muted-foreground/50 select-none text-right tabular-nums">
        {lineNumber === null ? "" : String(lineNumber)}
      </span>
      <span
        className={cn(
          "select-none",
          row.kind === "added" && "text-success ",
          row.kind === "removed" && "text-destructive "
        )}
        aria-hidden
      >
        {rowSigns[row.kind]}
      </span>
      <span
        className={cn(
          "min-w-0 break-all whitespace-pre-wrap",
          row.kind === "added" && "text-success ",
          row.kind === "removed" && "text-destructive "
        )}
      >
        {row.text || " "}
      </span>
    </span>
  )
}
