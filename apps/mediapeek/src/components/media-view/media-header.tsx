import type { ComponentProps, ReactNode } from "react"

import { OptionsMenu } from "~/components/media-view/options-menu"
import { Separator } from "~/components/ui/separator"
import { hasEstimatedSize } from "~/modules/reports/media-report"
import type { MediaReport } from "~/modules/reports/media-report"

import { ArchiveEstimateTooltip } from "./archive-estimate-tooltip"
import { MediaIcon } from "./media-icon"
import { ReportHeader } from "./report-header"

type HeaderProps = Omit<ComponentProps<typeof OptionsMenu>, "filename"> & { report: MediaReport }
export function MediaHeader({ report, ...options }: HeaderProps) {
  const { file } = report
  const displayFilename = file.displayName
  const displayArchiveName = file.archive?.name
  return (
    <ReportHeader title={displayFilename} archiveName={displayArchiveName}>
      <MediaMetadata report={report}>
        <OptionsMenu key={options.url} {...options} filename={displayFilename} />
      </MediaMetadata>
    </ReportHeader>
  )
}

function MediaMetadata({ report, children }: { report: MediaReport; children?: ReactNode }) {
  const { file } = report
  return (
    <div className="text-muted-foreground flex w-full flex-wrap items-center gap-4 text-sm">
      {file.duration && <span>{file.duration}</span>}
      {file.size && (
        <>
          {file.duration && <Separator orientation="vertical" />}
          <span className="inline-flex items-center gap-2">
            <span>{file.size}</span>
            {hasEstimatedSize(file) && <ArchiveEstimateTooltip metric="size" />}
          </span>
        </>
      )}
      {(children || report.badges.length > 0) && (
        <div className="border-border flex flex-wrap items-center gap-3 sm:flex-1 sm:border-l sm:pl-4">
          {report.badges.length > 0 &&
            report.badges.map((icon) => <MediaIcon key={icon} name={icon} className="h-5" />)}
          {children && <div className="ml-auto flex items-center gap-2">{children}</div>}
        </div>
      )}
    </div>
  )
}
