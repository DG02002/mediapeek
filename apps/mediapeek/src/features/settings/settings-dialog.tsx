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
import { Switch } from "~/components/ui/switch"
import { clearStoredReports } from "~/modules/reports/report-storage"

import {
  mediaViews,
  setDefaultMediaView,
  useDefaultMediaView,
  useOutputDetail,
  setOutputDetail,
} from "./media-view-preference"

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
          <span className="font-normal">
            <SelectValue />
          </span>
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
  const detail = useOutputDetail()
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
      toast.error("Couldn’t clear your history. Reload the page, then try again.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog>
      <DialogTrigger
        data-action-trigger=""
        className="grid size-11 cursor-pointer place-items-center sm:size-10"
        aria-label="Settings"
      >
        <Icon icon={Settings01Icon} className="size-6" />
      </DialogTrigger>
      <DialogPopup className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <div className="flex flex-col gap-5 text-base sm:text-sm">
            <PreferenceSelect label="Theme" items={themes} selected={theme} onSelect={setTheme} />
            <PreferenceSelect
              label="Default MediaInfo view"
              items={mediaViews}
              selected={defaultView}
              onSelect={setDefaultMediaView}
            />
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <span className="flex flex-col gap-1">
                <span className="font-medium">Full Details</span>
                <span className="text-sm text-muted-foreground">
                  Show all internal MediaInfo tags in Text and JSON.
                </span>
              </span>
              <Switch
                aria-label="Full Details"
                checked={detail === "full"}
                onCheckedChange={(checked) => setOutputDetail(checked ? "full" : "normal")}
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5">
              <div className="flex flex-col gap-1">
                <h3 className="font-medium">History</h3>
                <p className="text-sm text-muted-foreground">Saved in this browser.</p>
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
