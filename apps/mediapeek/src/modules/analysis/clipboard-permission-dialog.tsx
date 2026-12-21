import { useRef, useState } from "react"

import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogPopup,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "~/components/ui/dialog"

import type { ClipboardPermission } from "./use-clipboard-url"
interface ClipboardPermissionDialogProps {
  clipboardPermission: ClipboardPermission
  open: boolean
  onAllow: () => Promise<boolean>
  onOpenChange: (open: boolean) => void
}

export function ClipboardPermissionDialog({
  clipboardPermission,
  open,
  onAllow,
  onOpenChange,
}: ClipboardPermissionDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const [isRequesting, setIsRequesting] = useState(false)
  const isDenied = clipboardPermission === "denied"
  const requestAccess = async () => {
    setIsRequesting(true)
    try {
      if (await onAllow()) {
        onOpenChange(false)
      }
    } finally {
      setIsRequesting(false)
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup initialFocus={cancelRef}>
        <DialogHeader>
          <DialogTitle>{isDenied ? "Allow clipboard access" : "Paste links faster"}</DialogTitle>
          <DialogDescription>
            {isDenied
              ? "Your browser blocked clipboard access. Allow it for MediaPeek in the site settings, then try again."
              : "Allow MediaPeek to suggest a copied media URL. Nothing is submitted until you choose to analyze it."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button ref={cancelRef} variant="ghost" disabled={isRequesting} />}>Not now</DialogClose>
          <Button loading={isRequesting} onClick={() => void requestAccess()}>
            {isDenied ? "Try again" : "Allow clipboard access"}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}
