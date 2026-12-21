import { Delete02Icon, Settings01Icon, UnfoldMoreIcon } from "@hugeicons/core-free-icons"
import { useId, useState } from "react"

import { toast } from "~/components/notifications"
import { useTheme } from "~/components/theme-provider"
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogPopup,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogClose,
} from "~/components/ui/alert-dialog"
import { Button } from "~/components/ui/button"
import { Dialog, DialogTrigger, DialogPopup, DialogHeader, DialogTitle, DialogPanel } from "~/components/ui/dialog"
import { Icon } from "~/components/ui/icon"
import { Select, SelectPrimitive, SelectValue, SelectPopup, SelectItem } from "~/components/ui/select"
import { clearStoredReports } from "~/modules/reports/report-storage"

import { mediaViews, setDefaultMediaView, useDefaultMediaView } from "./media-view-preference"

const themes = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const

function PreferenceSelect<T extends string>({
  label,
  items,
  selected,
  onSelect,
}: {
  label: string
  items: ReadonlyArray<{ value: T; label: string }>
  selected: T
  onSelect: (value: T) => void
}) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-3">
      <h3 id={id} className="font-medium">
        {label}
      </h3>
      <Select
        items={items}
        value={selected}
        onValueChange={(value) => {
          if (value) onSelect(value)
        }}
      >
        <SelectPrimitive.Trigger aria-labelledby={id} render={<Button variant="ghost" type="button" />}>
          <SelectValue />
          <Icon icon={UnfoldMoreIcon} />
        </SelectPrimitive.Trigger>
        <SelectPopup>
          {items.map(({ value, label }) => (
            <SelectItem key={value} value={value} className="in-data-[side=none]:min-w-0">
              {label}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </div>
  )
}

export function SettingsDialog() {
  const defaultView = useDefaultMediaView()
  const { theme, setTheme } = useTheme()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  async function clear() {
    setBusy(true)
    try {
      await clearStoredReports()
      setConfirm(false)
      toast.success("History cleared.")
    } catch {
      toast.error("Could not clear history. Try again.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="ghost" size="icon-xl" aria-label="Settings" />}>
        <Icon icon={Settings01Icon} className="size-6" />
      </DialogTrigger>
      <DialogPopup className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <div className="flex flex-col gap-5 text-sm">
            <PreferenceSelect label="Theme" items={themes} selected={theme} onSelect={setTheme} />
            <PreferenceSelect
              label="Default MediaInfo view"
              items={mediaViews}
              selected={defaultView}
              onSelect={setDefaultMediaView}
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5">
              <div className="flex flex-col gap-1">
                <h3 className="font-medium">History</h3>
                <p className="text-muted-foreground">Stored only in this browser.</p>
              </div>
              <AlertDialog
                open={confirm}
                onOpenChange={(open) => {
                  if (!busy) setConfirm(open)
                }}
              >
                <AlertDialogTrigger render={<Button type="button" variant="ghost" />}>
                  <span className="text-destructive-foreground inline-flex items-center gap-2">
                    <Icon icon={Delete02Icon} />
                    Clear history
                  </span>
                </AlertDialogTrigger>
                <AlertDialogPopup>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Clear history?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will stop active analyses and permanently delete all saved URLs, metadata, and errors from
                      this browser. You can’t undo this.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogClose render={<Button type="button" variant="ghost" disabled={busy} />}>
                      Cancel
                    </AlertDialogClose>
                    <Button type="button" variant="destructive" loading={busy} onClick={() => void clear()}>
                      Clear history
                    </Button>
                  </AlertDialogFooter>
                </AlertDialogPopup>
              </AlertDialog>
            </div>
          </div>
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  )
}
