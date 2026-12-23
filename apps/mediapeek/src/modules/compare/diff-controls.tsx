import { Switch } from "~/components/ui/switch"

import type { DiffPreferences, DiffSettings } from "./diff-settings"

export function DiffControls({
  settings,
  onChange,
}: {
  settings: DiffSettings
  onChange: (value: DiffPreferences) => void
}) {
  return (
    <div
      role="group"
      aria-label="Comparison display"
      className="flex flex-wrap items-center gap-x-5 text-sm max-sm:w-full max-sm:justify-between max-sm:gap-x-2"
    >
      <label className="flex min-h-11 cursor-pointer items-center gap-2">
        <Switch
          checked={settings.overflow === "wrap"}
          onCheckedChange={(checked) => onChange({ overflow: checked ? "wrap" : "scroll" })}
        />
        Wrap lines
      </label>
      <label className="flex min-h-11 cursor-pointer items-center gap-2">
        <Switch
          checked={!settings.expandUnchanged}
          onCheckedChange={(checked) => onChange({ expandUnchanged: !checked })}
        />
        Changes only
      </label>
    </div>
  )
}
