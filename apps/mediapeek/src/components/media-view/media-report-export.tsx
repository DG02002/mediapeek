import type { Ref } from "react"

import { MEDIA_EXPORT_WIDTH_PX } from "~/constants"
import { cn } from "~/lib/utils"
import { hasEstimatedSize } from "~/modules/reports/media-report"
import type { MediaReport } from "~/modules/reports/media-report"

import { ExportBadgeTheme } from "./export-badge-theme"
import { MediaIcon } from "./media-icon"
import { MediaReportSections } from "./media-report-sections"

interface MediaReportExportProps {
  ref: Ref<HTMLDivElement>
  theme: "light" | "dark"
  report: MediaReport
  showOriginalTitles: boolean
}

const breakAfterSeparators = (name: string) => name.replaceAll(/[._-]+/g, "$&\u200B")

export function MediaReportExport({ report, showOriginalTitles, theme, ref }: MediaReportExportProps) {
  const { file, badges } = report
  return (
    <div
      ref={ref}
      data-png-export=""
      aria-hidden="true"
      inert
      className={theme + " text-foreground flex w-(--export-width) flex-col p-2 inset-ring inset-ring-border"}
      style={{ "--scheme": theme, "--export-width": `${MEDIA_EXPORT_WIDTH_PX}px` }}
    >
      <div className="export-sheet bg-background min-h-0 flex-1 space-y-10 px-10 pt-11 pb-10">
        <ExportBadgeTheme value={theme}>
          <header className="space-y-5">
            <div className="space-y-2">
              {file.archive?.name && (
                <p className="text-muted-foreground text-xs font-medium wrap-anywhere uppercase">
                  {breakAfterSeparators(file.archive.name)}
                </p>
              )}
              <h1 className="text-4xl leading-tight font-semibold tracking-tight text-balance wrap-anywhere">
                {breakAfterSeparators(file.displayName)}
              </h1>
            </div>
            {(file.duration || file.size || badges.length > 0) && (
              <div className="text-muted-foreground flex items-center gap-4 text-sm whitespace-nowrap">
                {file.duration && <span className="shrink-0">{file.duration}</span>}
                {file.size && (
                  <span className={cn("shrink-0", file.duration && "border-s ps-4")}>
                    {hasEstimatedSize(file) && "≈ "}
                    {file.size}
                  </span>
                )}
                {badges.length > 0 && (
                  <div
                    className={cn(
                      "flex min-w-0 flex-wrap items-center gap-3",
                      (file.duration || file.size) && "border-s ps-4"
                    )}
                  >
                    {badges.map((badge) => (
                      <MediaIcon key={badge} name={badge} className="h-6" />
                    ))}
                  </div>
                )}
              </div>
            )}
          </header>
          <MediaReportSections report={report} showOriginalTitles={showOriginalTitles} className="space-y-9" />
        </ExportBadgeTheme>
      </div>
      <footer className="flex items-center gap-5 px-10 pt-6 pb-5">
        <img src={theme === "dark" ? "/badges/icon-light.webp" : "/badges/icon-dark.webp"} alt="" className="size-20" />
        <div>
          <p className="text-3xl font-semibold tracking-tight">MediaPeek</p>
          <p className="text-foreground/70 mt-1 text-sm">See what’s inside any media link.</p>
          <p className="text-sm font-medium">mediapeek.dg02002.workers.dev</p>
        </div>
        <img
          className="ms-auto size-28 shrink-0 rounded-xl"
          src="/mediapeek-qr.png"
          alt="Scan to open the MediaPeek homepage"
        />
      </footer>
    </div>
  )
}
