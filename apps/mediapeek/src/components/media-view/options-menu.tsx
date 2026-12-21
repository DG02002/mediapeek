import { MoreVerticalIcon, Copy01Icon, Share08Icon, Image01Icon } from "@hugeicons/core-free-icons"
import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"
import { useRef, useState } from "react"

import { toast } from "~/components/notifications"
import { Button, buttonVariants } from "~/components/ui/button"
import { Dialog, DialogPopup, DialogPanel, DialogHeader, DialogTitle, DialogFooter } from "~/components/ui/dialog"
import { Icon } from "~/components/ui/icon"
import { Input } from "~/components/ui/input"
import {
  Menu,
  MenuTrigger,
  MenuPopup,
  MenuCheckboxItem,
  MenuSeparator,
  MenuSub,
  MenuSubTrigger,
  MenuSubPopup,
  MenuItem,
} from "~/components/ui/menu"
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
  onExportPng,
  isExportingPng,
}: OptionsMenuProps) {
  const { handleCopy, getShareUrl } = useMediaActions({ data, url, session, requestTurnstileToken })
  const available = stored ? formats.filter(({ id }) => data[id] !== undefined) : formats
  const [open, setOpen] = useState(false)
  const [link, setLink] = useState<{ url: string; label: string } | null>(null)
  const [sharing, setSharing] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  async function share(id: AnalysisOutputId, label: string) {
    setSharing(true)
    try {
      const address = await getShareUrl(id, label)
      if (address) {
        setOpen(true)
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
  return (
    <>
      <Menu>
        <MenuTrigger render={<Button ref={trigger} variant="ghost" size="icon" aria-label="Options" />}>
          <Icon icon={MoreVerticalIcon} />
        </MenuTrigger>
        <MenuPopup align="end" aria-label="Report options">
          <MenuCheckboxItem variant="switch" checked={isTextView} onCheckedChange={setIsTextView}>
            View as text
          </MenuCheckboxItem>
          <MenuCheckboxItem variant="switch" checked={showOriginalTitles} onCheckedChange={setShowOriginalTitles}>
            Show original titles
          </MenuCheckboxItem>
          <MenuSeparator />
          {(["Copy", "Share"] as const).map((action) => (
            <MenuSub key={action}>
              <MenuSubTrigger disabled={!available.length || (action === "Share" && sharing)}>
                <Icon icon={action === "Copy" ? Copy01Icon : Share08Icon} />
                {action}
              </MenuSubTrigger>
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
          <MenuSub>
            <MenuSubTrigger disabled={isExportingPng}>
              <Icon icon={Image01Icon} />
              Export PNG
            </MenuSubTrigger>
            <MenuSubPopup aria-label="PNG theme">
              <MenuItem onClick={() => void exportPng("light")}>Light</MenuItem>
              <MenuItem onClick={() => void exportPng("dark")}>Dark</MenuItem>
            </MenuSubPopup>
          </MenuSub>
        </MenuPopup>
      </Menu>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        onOpenChangeComplete={(visible) => {
          if (!visible) setLink(null)
        }}
      >
        <DialogPopup finalFocus={trigger}>
          <DialogHeader>
            <DialogTitle>Link created</DialogTitle>
          </DialogHeader>
          {link && (
            <>
              <DialogPanel>
                <div className="grid gap-3">
                  <p role="status">
                    The {link.label} metadata for {filename} was encrypted and uploaded to PrivateBin.
                  </p>
                  <Input
                    aria-label="Link"
                    readOnly
                    value={link.url}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </div>
              </DialogPanel>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() =>
                    void copyShareLinkToClipboard(link.url).then((ok) => {
                      if (ok) setOpen(false)
                    })
                  }
                >
                  Copy link
                </Button>
                <a
                  className={buttonVariants()}
                  href={link.url}
                  rel="noreferrer"
                  target="_blank"
                  onClick={() => setOpen(false)}
                >
                  Open
                </a>
              </DialogFooter>
            </>
          )}
        </DialogPopup>
      </Dialog>
    </>
  )
}
