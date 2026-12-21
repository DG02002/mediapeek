import { Settings01Icon } from "@hugeicons/core-free-icons"
import { useState } from "react"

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
import { Select, SelectTrigger, SelectValue, SelectPopup, SelectItem } from "~/components/ui/select"
import { clearStoredReports } from "~/modules/reports/report-storage"

const themes = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const

export function SettingsDialog() {
  const { theme, setTheme } = useTheme()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  async function clear() {
    setBusy(true)
    try {
      await clearStoredReports()
      setConfirm(false)
      toast.success("All saved reports deleted.")
    } catch {
      toast.error("Could not delete saved reports. Try again.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="ghost" size="icon" aria-label="Settings" />}>
        <Icon icon={Settings01Icon} />
      </DialogTrigger>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span>Theme</span>
              <div>
                <Select
                  items={themes}
                  value={theme}
                  onValueChange={(value) => {
                    if (value) setTheme(value)
                  }}
                >
                  <SelectTrigger aria-label="Theme">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectPopup>
                    {themes.map(({ value, label }) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-between gap-4 border-t pt-4">
              <span>Saved reports</span>
              <AlertDialog
                open={confirm}
                onOpenChange={(open) => {
                  if (!busy) setConfirm(open)
                }}
              >
                <AlertDialogTrigger render={<Button variant="outline" />}>Delete all reports</AlertDialogTrigger>
                <AlertDialogPopup>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete all saved reports?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This stops active analyses and permanently removes all reports and errors from this browser. Your
                      theme will stay unchanged.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogClose render={<Button variant="ghost" disabled={busy} />}>Cancel</AlertDialogClose>
                    <Button variant="destructive" loading={busy} onClick={() => void clear()}>
                      Delete all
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
