import { MoreVerticalIcon } from "@hugeicons/core-free-icons"
import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"
import { useState } from "react"

import { Button, Modal } from "~/components/controls"
import { toast } from "~/components/notifications"
import { Icon } from "~/components/ui/icon"
import { CLIPBOARD_ACCESS_BLOCKED_MESSAGE } from "~/lib/clipboard"
import type { AnalysisSession } from "~/modules/analysis/analysis-session"
import { useMediaActions } from "~/modules/share/use-media-actions"

import type { MediaPngExportTheme } from "./media-export"

interface OptionsMenuProps {
  stored: boolean
  data: Partial<Record<string, string>>
  url: string
  filename: string
  session: Pick<AnalysisSession, "output">
  requestTurnstileToken?: () => Promise<string | null>
  isTextView: boolean
  setIsTextView: (val: boolean) => void
  showOriginalTitles: boolean
  setShowOriginalTitles: (val: boolean) => void
  className?: string
  onExportPng: (theme: MediaPngExportTheme) => Promise<void>
  isExportingPng: boolean
}

const formats: ReadonlyArray<{ id: AnalysisOutputId; label: string }> = [
  { id: "json", label: "JSON" },
  { id: "text", label: "Text" },
  { id: "xml", label: "XML" },
  { id: "html", label: "HTML" },
]
const copyShareLinkToClipboard = async (url: string) => {
  try {
    await navigator.clipboard.writeText(url)
    toast.success("Link Copied")
    return true
  } catch {
    toast.error("Copy Failed", { description: CLIPBOARD_ACCESS_BLOCKED_MESSAGE })
    return false
  }
}

export function OptionsMenu({
  stored,
  data,
  url,
  filename,
  session,
  requestTurnstileToken,
  isTextView,
  setIsTextView,
  showOriginalTitles,
  setShowOriginalTitles,
  className,
  onExportPng,
  isExportingPng,
}: OptionsMenuProps) {
  const { handleCopy, getShareUrl } = useMediaActions({ data, url, session, requestTurnstileToken })
  const available = stored ? formats.filter(({ id }) => data[id] !== undefined) : formats
  const [open, setOpen] = useState(false)
  const [link, setLink] = useState<{ url: string; label: string } | null>(null)
  const [sharing, setSharing] = useState(false)
  async function share(id: AnalysisOutputId, label: string) {
    setSharing(true)
    try {
      const address = await getShareUrl(id, label)
      if (address) {
        setLink({ url: address, label })
      }
    } finally {
      setSharing(false)
    }
  }
  async function exportPng(theme: MediaPngExportTheme) {
    try {
      await onExportPng(theme)
      toast.success("PNG report exported in " + theme + " theme.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to export PNG report.")
    }
  }
  function close() {
    setOpen(false)
    setLink(null)
  }
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className={className}
        aria-label="Options"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Icon icon={MoreVerticalIcon} size={20} />
      </Button>
      <Modal open={open} onOpenChange={close} title={link ? "Link created" : "Report options"}>
        {link ? (
          <>
            <p role="status">
              The {link.label} metadata for {filename} was encrypted and uploaded to PrivateBin.
            </p>
            <input
              aria-label="Link"
              readOnly
              value={link.url}
              onFocus={(event) => event.currentTarget.select()}
              className="w-full rounded-md border p-2"
            />
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  void copyShareLinkToClipboard(link.url).then((ok) => {
                    if (ok) {
                      close()
                    }
                  })
                }
              >
                Copy Link
              </Button>
              <a className="action default" href={link.url} rel="noreferrer" target="_blank" onClick={close}>
                Open
              </a>
            </div>
          </>
        ) : (
          <>
            <label>
              <input type="checkbox" checked={isTextView} onChange={() => setIsTextView(!isTextView)} /> View as Text
            </label>
            <label>
              <input
                type="checkbox"
                checked={showOriginalTitles}
                onChange={() => setShowOriginalTitles(!showOriginalTitles)}
              />{" "}
              Show Original Titles
            </label>
            <div className="flex flex-wrap gap-2">
              {(["light", "dark"] as const).map((theme) => (
                <Button
                  key={theme}
                  disabled={isExportingPng}
                  variant="outline"
                  onClick={() => {
                    close()
                    void exportPng(theme)
                  }}
                >
                  Export {theme} PNG
                </Button>
              ))}
            </div>
            {available.map(({ id, label }) => (
              <div key={id} className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    handleCopy(id, label)
                    close()
                  }}
                >
                  Copy {label}
                </Button>
                <Button disabled={sharing} onClick={() => void share(id, label)}>
                  Share {label}
                </Button>
              </div>
            ))}
            {stored && available.length < formats.length && <p>Only formats saved with this report are available.</p>}
            {sharing && <p role="status">Encrypting and uploading…</p>}
          </>
        )}
      </Modal>
    </>
  )
}
