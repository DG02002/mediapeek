import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { useRef, useState } from "react"

import {
  AlertDialog,
  AlertDialogPopup,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogClose,
} from "~/components/ui/alert-dialog"
import { Button } from "~/components/ui/button"
import { Icon } from "~/components/ui/icon"

import type { ClipboardPermission } from "./use-clipboard-url"
interface ClipboardPermissionDialogProps {
  clipboardPermission: ClipboardPermission
  open: boolean
  onAllow: () => Promise<boolean>
  onOpenChange: (open: boolean) => void
}

function ClipboardPreview() {
  return (
    <div aria-hidden="true" className="bg-muted/35 relative shrink-0 overflow-hidden rounded-t-2xl border-b px-6 py-8">
      <div className="clipboard-suggestion mb-2 border-s border-transparent ps-4">
        <span className="shimmer shimmer-color-blue-500/60 block w-fit max-w-full truncate text-base">
          https://example.com/movie.mp4
        </span>
      </div>
      <div className="clipboard-field rounded-lg bg-background border-input flex h-13 sm:h-12 items-center gap-2 border pr-0.75 pl-4">
        <span className="text-muted-foreground/72 flex-1 truncate text-base">https://example.com/video</span>
        <span className="clipboard-arrow grid size-11 sm:size-10 shrink-0 place-items-center opacity-50">
          <Icon icon={ArrowRight02Icon} className="size-6" />
        </span>
      </div>
      <svg
        viewBox="0 0 28 28"
        className="clipboard-pointer fill-background stroke-foreground absolute top-3/5 left-1/2 size-6 drop-shadow-sm motion-reduce:hidden"
      >
        <path d="M5 3.5 22.1 17l-8.4 1.2-4.6 7.1L5 3.5Z" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </div>
  )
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
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogPopup initialFocus={cancelRef}>
        <div className="min-h-0 overflow-y-auto">
          <ClipboardPreview />
          <AlertDialogHeader>
            <AlertDialogTitle>{isDenied ? "Allow clipboard access" : "Paste links faster"}</AlertDialogTitle>
            <AlertDialogDescription>
              {isDenied
                ? "Your browser blocked clipboard access. Allow it for MediaPeek in the site settings, then try again."
                : "Allow MediaPeek to suggest a copied media URL. Nothing is submitted until you choose to analyze it."}
            </AlertDialogDescription>
          </AlertDialogHeader>
        </div>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button ref={cancelRef} variant="ghost" disabled={isRequesting} />}>
            Not now
          </AlertDialogClose>
          <Button loading={isRequesting} onClick={() => void requestAccess()}>
            {isDenied ? "Try again" : "Allow clipboard access"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  )
}
