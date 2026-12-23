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

export function MediaReportExport({ report, showOriginalTitles, theme, ref }: MediaReportExportProps) {
  const { file, badges } = report
  return (
    <div
      ref={ref}
      data-png-export=""
      aria-hidden="true"
      inert
      className={
        theme + " bg-background text-foreground w-(--export-width) [color-scheme:var(--scheme)] space-y-10 px-12 py-10"
      }
      style={{ "--scheme": theme, "--export-width": `${MEDIA_EXPORT_WIDTH_PX}px` }}
    >
      <ExportBadgeTheme value={theme}>
        <header className="border-border space-y-6 border-b pb-8">
          <div className="space-y-2">
            {file.archive?.name && (
              <p className="text-muted-foreground text-xs font-medium break-all uppercase">{file.archive.name}</p>
            )}
            <h1 className="text-3xl font-medium break-all">{file.displayName}</h1>
          </div>
          {(file.duration || file.size || badges.length > 0) && (
            <div className="text-muted-foreground flex items-center gap-4 text-sm">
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
        <MediaReportSections report={report} showOriginalTitles={showOriginalTitles} className="space-y-8" />
      </ExportBadgeTheme>
      <footer className="flex items-center gap-4 border-t pt-8">
        <img src={theme === "dark" ? "/badges/icon-light.webp" : "/badges/icon-dark.webp"} alt="" className="size-14" />
        <div>
          <p className="text-xl font-medium">MediaPeek</p>
          <p className="text-muted-foreground text-sm">Inspect video, audio, and subtitle metadata from a URL.</p>
        </div>
        <img className="ms-auto size-28 shrink-0" src="/mediapeek-qr.png" alt="Scan to open the MediaPeek homepage" />
      </footer>
    </div>
  )
}
