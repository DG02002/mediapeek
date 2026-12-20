import { useId, useLayoutEffect, useRef } from "react"
import type { ComponentProps, ReactNode } from "react"

import { cn } from "~/lib/utils"

import { Toaster } from "./notifications"

type Style = {
  variant?: "outline" | "ghost" | "default" | "destructive"
  size?: "icon" | "sm" | "lg" | "default" | "icon-xs"
  className?: string
}
export function buttonVariants({ variant = "default", size, className }: Style = {}) {
  return cn("action", variant, size, className)
}
export function Button({ variant, size, className, ...props }: Style & ComponentProps<"button">) {
  return <button type="button" {...props} className={buttonVariants({ variant, size, className })} />
}
export function Alert({ variant, id, children }: { variant?: "destructive"; id?: string; children: ReactNode }) {
  return (
    <div role="alert" id={id} className={cn("rounded-xl border p-4 text-sm", variant && "text-destructive")}>
      {children}
    </div>
  )
}
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-lg bg-muted", className)} />
}
export function Modal({
  open,
  onOpenChange,
  title,
  children,
  preview,
  initialFocus,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  children: ReactNode
  preview?: ReactNode
  initialFocus?: { current: HTMLElement | null }
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!open || !dialog) {
      return
    }
    dialog.showModal()
    initialFocus?.current?.focus()
    return () => dialog.close()
  }, [open, initialFocus])
  if (!open) {
    return null
  }
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={() => onOpenChange(false)}
      onClick={(event) => {
        if (event.target !== event.currentTarget) {
          return
        }
        const box = event.currentTarget.getBoundingClientRect()
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        ) {
          onOpenChange(false)
        }
      }}
    >
      {preview}
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        <Button variant="ghost" size="icon" aria-label="Close" onClick={() => onOpenChange(false)}>
          ×
        </Button>
      </div>
      {children}
      <Toaster />
    </dialog>
  )
}
