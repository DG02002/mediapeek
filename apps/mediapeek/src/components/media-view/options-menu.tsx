import { MoreVerticalIcon } from "@hugeicons/core-free-icons"
import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"
import { useRef, useState } from "react"

import { toast } from "~/components/notifications"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Dialog,
  DialogTrigger,
  DialogPopup,
  DialogPanel,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "~/components/ui/dialog"
import { Field, FieldLabel } from "~/components/ui/field"
import { Icon } from "~/components/ui/icon"
import { Input } from "~/components/ui/input"
import { Separator } from "~/components/ui/separator"
import { Switch } from "~/components/ui/switch"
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
  const generation = useRef(0)
  async function share(id: AnalysisOutputId, label: string) {
    const current = generation.current
    setSharing(true)
    try {
      const address = await getShareUrl(id, label)
      if (address && current === generation.current) {
        setLink({ url: address, label })
      }
    } finally {
      if (current === generation.current) setSharing(false)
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
    generation.current++
    setSharing(false)
    setOpen(false)
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(visible) => (visible ? setOpen(true) : close())}
      onOpenChangeComplete={(visible) => {
        if (!visible) setLink(null)
      }}
    >
      <DialogTrigger render={<Button variant="ghost" size="icon" className={className} aria-label="Options" />}>
        <Icon icon={MoreVerticalIcon} size={20} />
      </DialogTrigger>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{link ? "Link created" : "Report options"}</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <div className="grid gap-4">
            {link ? (
              <>
                <p role="status">
                  The {link.label} metadata for {filename} was encrypted and uploaded to PrivateBin.
                </p>
                <Input aria-label="Link" readOnly value={link.url} onFocus={(event) => event.currentTarget.select()} />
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
                  <a className={buttonVariants()} href={link.url} rel="noreferrer" target="_blank" onClick={close}>
                    Open
                  </a>
                </div>
              </>
            ) : (
              <>
                <Field>
                  <FieldLabel>
                    View as Text
                    <Switch checked={isTextView} onCheckedChange={setIsTextView} />
                  </FieldLabel>
                </Field>
                <Field>
                  <FieldLabel>
                    Show Original Titles
                    <Switch checked={showOriginalTitles} onCheckedChange={setShowOriginalTitles} />
                  </FieldLabel>
                </Field>
                <div className="flex flex-wrap gap-2">
                  {(["light", "dark"] as const).map((theme) => (
                    <Button
                      key={theme}
                      loading={isExportingPng}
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
                <Separator />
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
                    <Button loading={sharing} onClick={() => void share(id, label)}>
                      Share {label}
                    </Button>
                  </div>
                ))}
                {stored && available.length < formats.length && (
                  <p>Only formats saved with this report are available.</p>
                )}
                {sharing && <p role="status">Encrypting and uploading…</p>}
              </>
            )}
          </div>
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Done</DialogClose>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}
