import { useCallback, useRef, useState } from "react"
import type { RefObject } from "react"

import { Button } from "~/components/ui/button"
import { Dialog, DialogClose, DialogFooter, DialogHeader, DialogPopup, DialogTitle } from "~/components/ui/dialog"
import { RadioGroupPrimitive, RadioPrimitive } from "~/components/ui/radio-group"
import { SegmentedControl, SegmentedControlItem } from "~/components/ui/segmented-control"
import { MEDIA_EXPORT_SCALE, MEDIA_EXPORT_WIDTH_PX } from "~/constants"
import type { MediaReport } from "~/modules/reports/media-report"

import { exportMediaReportAsPng } from "./media-export"
import type { MediaPngExportTheme } from "./media-export"
import { MediaReportExport } from "./media-report-export"

interface ExportDialogProps {
  report: MediaReport
  trigger: RefObject<HTMLButtonElement | null>
  showOriginalTitles: boolean
  onClose: () => void
}

export function ExportDialog({ report, trigger, showOriginalTitles, onClose }: ExportDialogProps) {
  const [open, setOpen] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [theme, setTheme] = useState<MediaPngExportTheme>(() =>
    document.documentElement.classList.contains("dark") ? "dark" : "light"
  )
  const [scale, setScale] = useState<2 | 4>(MEDIA_EXPORT_SCALE)
  const content = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState({ fit: 1, height: 0 })

  const viewport = useCallback((frame: HTMLDivElement | null) => {
    const page = content.current
    if (!frame || !page) return
    const measure = () =>
      setLayout({ fit: Math.min(1, frame.clientWidth / MEDIA_EXPORT_WIDTH_PX), height: page.offsetHeight })
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    observer.observe(page)
    measure()
    return () => observer.disconnect()
  }, [])

  async function download() {
    const element = content.current
    if (!element || busy) return
    setBusy(true)
    setError(undefined)
    try {
      await exportMediaReportAsPng({ element, filename: report.file.displayName, theme, scale })
      setOpen(false)
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "Couldn’t create the image. Try a smaller size.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) setOpen(next)
      }}
      onOpenChangeComplete={(visible) => {
        if (!visible) onClose()
      }}
    >
      <DialogPopup className="sm:max-w-3xl" finalFocus={trigger} showCloseButton={false}>
        <DialogHeader className="flex-row flex-wrap items-baseline justify-between">
          <DialogTitle>Download PNG</DialogTitle>
          <p className="text-muted-foreground text-sm whitespace-nowrap" aria-live="polite">
            {MEDIA_EXPORT_WIDTH_PX * scale}
            {layout.height > 0 && ` × ${layout.height * scale}`} px
          </p>
        </DialogHeader>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-6 pb-4">
          <div className="flex flex-wrap justify-between gap-3">
            <SegmentedControl
              render={<RadioGroupPrimitive aria-label="Theme" disabled={busy} value={theme} onValueChange={setTheme} />}
            >
              <SegmentedControlItem render={<RadioPrimitive.Root value="light" />}>Light</SegmentedControlItem>
              <SegmentedControlItem render={<RadioPrimitive.Root value="dark" />}>Dark</SegmentedControlItem>
            </SegmentedControl>
            <SegmentedControl
              render={
                <RadioGroupPrimitive
                  aria-label="Resolution"
                  disabled={busy}
                  value={scale}
                  onValueChange={(value) => {
                    setScale(value)
                    setError(undefined)
                  }}
                />
              }
            >
              {([MEDIA_EXPORT_SCALE, 4] as const).map((size) => (
                <SegmentedControlItem key={size} render={<RadioPrimitive.Root value={size} />}>
                  {size / MEDIA_EXPORT_SCALE}×
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
          <div
            className="export-preview min-h-32 overflow-y-auto rounded-xl border bg-muted p-3"
            role="region"
            aria-label="PNG preview"
            tabIndex={0}
          >
            <div
              ref={viewport}
              className="h-(--preview-height) overflow-hidden rounded-lg shadow-sm"
              style={{ "--preview-height": `${layout.height * layout.fit}px` }}
            >
              <div className="origin-top-left scale-(--preview-fit)" style={{ "--preview-fit": layout.fit }}>
                <MediaReportExport
                  ref={content}
                  report={report}
                  theme={theme}
                  showOriginalTitles={showOriginalTitles}
                />
              </div>
            </div>
          </div>
          {error && (
            <p role="alert" className="text-destructive-foreground text-sm">
              {error}
            </p>
          )}
        </div>
        <DialogFooter className="flex-row justify-between sm:justify-between">
          <DialogClose render={<Button variant="ghost" disabled={busy} />}>Cancel</DialogClose>
          <Button loading={busy} onClick={() => void download()}>
            Download
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}
