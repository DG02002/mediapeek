import { MoreHorizontalIcon } from "@hugeicons/core-free-icons"
import { analysisOutputFormats } from "@mediapeek/shared/analysis-output-formats"
import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"
import { useRef, useState } from "react"
import type { ReactNode } from "react"

import { ActionIcon } from "~/components/action-icon"
import { toast } from "~/components/notifications"
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogPopup,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogFooter,
} from "~/components/ui/alert-dialog"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Menu,
  MenuTrigger,
  MenuPopup,
  MenuCheckboxItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubTrigger,
  MenuSubPopup,
  MenuItem,
} from "~/components/ui/menu"
import { mediaViews, setOutputDetail, useOutputDetail, selectOutput } from "~/features/settings/media-view-preference"
import type { MediaViewMode } from "~/features/settings/media-view-preference"
import { CLIPBOARD_ACCESS_BLOCKED_MESSAGE } from "~/lib/clipboard"
import type { AnalysisSession } from "~/modules/analysis/analysis-session"
import { parseMediaReport } from "~/modules/reports/media-report"
import type { MediaReport } from "~/modules/reports/media-report"
import { useMediaActions } from "~/modules/share/use-media-actions"

import { CopyLinkButton } from "./copy-link-button"
import { ExportDialog } from "./export-dialog"

interface OptionsMenuProps {
  reportId?: string
  stored: boolean
  data: Partial<Record<string, string>>
  url: string
  filename: string
  session?: Pick<AnalysisSession, "output">
  requestTurnstileToken?: () => Promise<string | null>
  renderRow?: (trigger: ReactNode, actions: ReactNode, status?: string) => ReactNode
  children?: ReactNode
  view?: {
    report: MediaReport
    mode: MediaViewMode
    onReanalyze?: () => void
    refreshing?: boolean
    setMode: (val: MediaViewMode) => void
    showOriginalTitles: boolean
    setShowOriginalTitles: (val: boolean) => void
  }
}

const formats = analysisOutputFormats.choices()
// Chrome 152, Firefox 155 and Safari 27 added alpha(). Older browsers may draw the image wrong.
const canDownloadPng = () => CSS.supports("color", "alpha(from red / 50%)")
const copyLinkToClipboard = async (url: string) => {
  try {
    await navigator.clipboard.writeText(url)
    return true
  } catch {
    toast.error("Couldn’t copy", { description: CLIPBOARD_ACCESS_BLOCKED_MESSAGE })
    return false
  }
}

export function CopySourceLinkItem({ url }: { url: string }) {
  return <MenuItem onClick={() => void copyLinkToClipboard(url)}>Copy media URL</MenuItem>
}

export function OptionsMenu({
  reportId,
  stored,
  data,
  url,
  filename,
  session,
  requestTurnstileToken,
  view,
  renderRow,
  children,
}: OptionsMenuProps) {
  const { handleCopy, getShareUrl, status } = useMediaActions({
    reportId,
    data,
    url,
    session,
    requestTurnstileToken,
    inlineStatus: renderRow !== undefined,
  })
  const detail = useOutputDetail()
  const available = formats
    .map(({ id, label }) => ({ id: selectOutput(id, detail), label }) as const)
    .filter(({ id }) => !stored || data[id] !== undefined)
  const [open, setOpen] = useState(false)
  const [link, setLink] = useState<{ url: string; label: string } | null>(null)
  const [sharing, setSharing] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  async function share(id: AnalysisOutputId, label: string) {
    setSharing(true)
    const address = await getShareUrl(id, label).finally(() => setSharing(false))
    if (address) {
      setOpen(true)
      setLink({ url: address, label })
    }
  }
  const [preview, setPreview] = useState<MediaReport | null>(null)
  function openPreview() {
    if (view) return setPreview(view.report)
    const parsed = parseMediaReport({ json: data.json ?? "", sourceUrl: url })
    if (parsed.ok) setPreview(parsed.report)
    else toast.error("Couldn’t read the metadata. Analyze the link again.")
  }
  const actions = (
    <>
      {" "}
      {view && (
        <>
          <MenuSub>
            <MenuSubTrigger>View as</MenuSubTrigger>
            <MenuSubPopup aria-label="View as">
              <MenuRadioGroup aria-label="MediaInfo view" value={view.mode} onValueChange={view.setMode}>
                {mediaViews.map(({ value, label }) => (
                  <MenuRadioItem key={value} value={value}>
                    {label}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuSubPopup>
          </MenuSub>
          <MenuCheckboxItem
            variant="switch"
            checked={view.showOriginalTitles}
            onCheckedChange={view.setShowOriginalTitles}
          >
            Show original titles
          </MenuCheckboxItem>
          <MenuCheckboxItem
            variant="switch"
            checked={detail === "full"}
            onCheckedChange={(checked) => setOutputDetail(checked ? "full" : "normal")}
          >
            Full Details
          </MenuCheckboxItem>
          <MenuSeparator />
          {view.onReanalyze && (
            <MenuItem disabled={view.refreshing} onClick={view.onReanalyze}>
              {view.refreshing ? "Analyzing…" : "Analyze again"}
            </MenuItem>
          )}
        </>
      )}
      <CopySourceLinkItem url={url} />
      {(["Copy", "Share"] as const).map((action) => (
        <MenuSub key={action}>
          <MenuSubTrigger disabled={!available.length || (action === "Share" && sharing)}>{action}</MenuSubTrigger>
          <MenuSubPopup aria-label={action + " format"}>
            {available.map(({ id, label }) => (
              <MenuItem
                key={id}
                aria-label={action + " " + label}
                onClick={() => {
                  if (action === "Copy") handleCopy(id, label)
                  else void share(id, label)
                }}
              >
                {label}
              </MenuItem>
            ))}
          </MenuSubPopup>
        </MenuSub>
      ))}
      {canDownloadPng() && (
        <MenuItem disabled={!view && !data.json} onClick={openPreview}>
          Download PNG
        </MenuItem>
      )}
      {children && (
        <>
          <MenuSeparator />
          {children}
        </>
      )}
    </>
  )
  const menu = (
    <Menu>
      <MenuTrigger
        ref={trigger}
        data-action-trigger=""
        className={
          view
            ? "grid h-11 w-11 cursor-pointer place-items-center md:h-8"
            : "grid size-11 cursor-pointer place-items-center"
        }
        aria-label={view ? "Options" : "Actions for " + filename}
      >
        <ActionIcon icon={MoreHorizontalIcon} className="size-6" />
      </MenuTrigger>
      <MenuPopup align="end" aria-label="File options">
        {actions}
      </MenuPopup>
    </Menu>
  )
  return (
    <>
      {renderRow ? renderRow(menu, actions, status) : menu}
      {preview && (
        <ExportDialog
          report={preview}
          trigger={trigger}
          showOriginalTitles={view?.showOriginalTitles ?? false}
          onClose={() => setPreview(null)}
        />
      )}
      <AlertDialog
        open={open}
        onOpenChange={setOpen}
        onOpenChangeComplete={(visible) => {
          if (!visible) setLink(null)
        }}
      >
        <AlertDialogPopup finalFocus={trigger}>
          {link && (
            <>
              <AlertDialogHeader className="overflow-y-auto">
                <AlertDialogTitle>Share {link.label}</AlertDialogTitle>
                <AlertDialogDescription>
                  Anyone with the link can view the metadata for <bdi className="wrap-anywhere">{filename}</bdi>.
                </AlertDialogDescription>
                <div className="flex min-w-0 flex-col gap-2 text-left">
                  <div dir="ltr" className="flex items-center gap-2 rounded-lg bg-muted py-3 ps-3 pe-2">
                    <p className="min-w-0 flex-1 select-all break-all text-sm leading-relaxed">{link.url}</p>
                    <CopyLinkButton copy={() => copyLinkToClipboard(link.url)} />
                  </div>
                  <p className="text-muted-foreground text-sm">Expires one week after creation.</p>
                </div>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogClose render={<Button type="button" variant="ghost" />}>Close</AlertDialogClose>
                <a
                  className={buttonVariants()}
                  href={link.url}
                  rel="noreferrer"
                  target="_blank"
                  onClick={() => setOpen(false)}
                >
                  Open
                </a>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogPopup>
      </AlertDialog>
    </>
  )
}
