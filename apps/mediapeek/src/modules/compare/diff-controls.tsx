import type { FileDiffOptions } from "@pierre/diffs"

import { Switch } from "~/components/ui/switch"

type EditableKey = "expandUnchanged" | "overflow"
type OptionKey =
  | EditableKey
  | "disableBackground"
  | "disableLineNumbers"
  | "enableLineSelection"
  | "diffStyle"
  | "diffIndicators"
  | "lineDiffType"
  | "lineHoverHighlight"
  | "maxLineDiffLength"
export type DiffSettings = Required<Pick<FileDiffOptions<never, never>, OptionKey>>
export type DiffPreferences = Partial<Pick<DiffSettings, EditableKey>>
export const defaults: DiffSettings = {
  diffStyle: "split",
  diffIndicators: "bars",
  lineDiffType: "word-alt",
  lineHoverHighlight: "both",
  maxLineDiffLength: 1000,
  overflow: "scroll",
  disableBackground: false,
  disableLineNumbers: false,
  expandUnchanged: true,
  enableLineSelection: true,
}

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
