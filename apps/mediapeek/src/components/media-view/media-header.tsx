import type { ComponentProps, ReactNode } from "react"

import { OptionsMenu } from "~/components/media-view/options-menu"
import { hasEstimatedSize } from "~/modules/reports/media-report"
import type { MediaReport } from "~/modules/reports/media-report"

import { ArchiveEstimateTooltip } from "./archive-estimate-tooltip"
import { MediaIcon } from "./media-icon"
import { ReportHeader } from "./report-header"

type HeaderProps = Required<Pick<ComponentProps<typeof OptionsMenu>, "view">> &
  Omit<ComponentProps<typeof OptionsMenu>, "filename">
export function MediaHeader({ demo, ...options }: HeaderProps & { demo?: boolean }) {
  const { report } = options.view
  const { file } = report
  const displayFilename = file.displayName
  const displayArchiveName = file.archive?.name
  return (
    <ReportHeader
      as={demo ? "h2" : "h1"}
      sticky={!demo}
      showBack={Boolean(options.reportId)}
      title={displayFilename}
      archiveName={displayArchiveName}
    >
      <MediaMetadata report={report}>
        {!demo && <OptionsMenu key={options.url} {...options} filename={displayFilename} />}
      </MediaMetadata>
    </ReportHeader>
  )
}

function MetadataDivider() {
  return <span aria-hidden="true" className="h-4 w-px shrink-0 bg-border" />
}

function MediaMetadata({ report, children }: { report: MediaReport; children?: ReactNode }) {
  const { file } = report
  return (
    <div className="text-foreground flex w-full flex-wrap items-center gap-2 text-xs tabular-nums sm:text-sm">
      {file.duration && <span>{file.duration}</span>}
      {file.size && (
        <>
          {file.duration && <MetadataDivider />}
          <span className="inline-flex items-center gap-1">
            <span>{file.size}</span>
            {hasEstimatedSize(file) && <ArchiveEstimateTooltip metric="size" />}
          </span>
        </>
      )}
      {(children || report.badges.length > 0) && (
        <>
          {(file.duration || file.size) && report.badges.length > 0 && (
            <div className="hidden sm:flex">
              <MetadataDivider />
            </div>
          )}
          <div className="flex flex-wrap items-center min-w-0 grow gap-2 sm:flex-1 sm:gap-3">
            {report.badges.length > 0 &&
              report.badges.map((icon) => <MediaIcon key={icon} name={icon} className="h-4 bg-current sm:h-5" />)}
            {children && (
              <div
                data-media-actions=""
                className="absolute end-0 flex items-center gap-2 max-sm:-top-2.5 sm:max-md:-top-2 md:top-0"
              >
                {children}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
