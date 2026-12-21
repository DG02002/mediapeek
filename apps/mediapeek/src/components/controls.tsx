import type { ReactNode, RefObject } from "react"

import { Dialog, DialogPopup, DialogHeader, DialogTitle, DialogPanel } from "~/components/ui/dialog"

interface ModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  children: ReactNode
  preview?: ReactNode
  initialFocus?: RefObject<HTMLElement | null>
}

export function Modal({ open, onOpenChange, title, children, preview, initialFocus }: ModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup initialFocus={initialFocus}>
        <DialogHeader>
          {preview}
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <div className="grid gap-4">{children}</div>
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  )
}
