import { Settings02Icon } from "@hugeicons/core-free-icons"
import type { FileDiffOptions } from "@pierre/diffs"

import { Button } from "~/components/ui/button"
import { Icon } from "~/components/ui/icon"
import {
  Menu,
  MenuCheckboxItem,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
} from "~/components/ui/menu"

const choices = [
  [
    "diffStyle",
    "Diff layout",
    [
      ["split", "Split"],
      ["unified", "Unified"],
    ],
  ],
  [
    "diffIndicators",
    "Change markers",
    [
      ["bars", "Bars"],
      ["classic", "Plus and minus"],
      ["none", "None"],
    ],
  ],
  [
    "lineDiffType",
    "Highlight edits",
    [
      ["word-alt", "Grouped words"],
      ["word", "Words"],
      ["word-line", "First to last edit"],
      ["char", "Characters"],
      ["none", "None"],
    ],
  ],
  [
    "lineHoverHighlight",
    "Highlight on hover",
    [
      ["disabled", "Off"],
      ["line", "Line"],
      ["number", "Line number"],
      ["both", "Line and number"],
    ],
  ],
  [
    "maxLineDiffLength",
    "Highlight lines up to",
    [
      [250, "250 characters"],
      [500, "500 characters"],
      [1000, "1,000 characters"],
      [2000, "2,000 characters"],
      [5000, "5,000 characters"],
    ],
  ],
] as const

const toggles = [
  ["disableBackground", "Tint changed lines", true],
  ["disableLineNumbers", "Line numbers", true],
  ["expandUnchanged", "Show only modified lines", true],
  ["enableLineSelection", "Select lines", false],
] as const

type OptionKey = (typeof choices)[number][0] | (typeof toggles)[number][0] | "overflow"
export type DiffSettings = Required<Pick<FileDiffOptions<never, never>, OptionKey>>
export const defaults: DiffSettings = {
  diffStyle: "split",
  diffIndicators: "bars",
  lineDiffType: "word-alt",
  lineHoverHighlight: "disabled",
  maxLineDiffLength: 1000,
  overflow: "scroll",
  disableBackground: false,
  disableLineNumbers: false,
  expandUnchanged: false,
  enableLineSelection: false,
}

export function DiffControls({
  settings,
  onChange,
}: {
  settings: DiffSettings
  onChange: (value: DiffSettings) => void
}) {
  return (
    <Menu>
      <MenuTrigger render={<Button variant="outline" />}>
        <Icon icon={Settings02Icon} />
        View options
      </MenuTrigger>
      <MenuPopup align="end" aria-label="Diff view options">
        {choices.map(([key, label, items]) => (
          <MenuSub key={key}>
            <MenuSubTrigger disabled={key === "maxLineDiffLength" && settings.lineDiffType === "none"}>
              {label}
            </MenuSubTrigger>
            <MenuSubPopup aria-label={label}>
              <MenuRadioGroup
                value={settings[key]}
                onValueChange={(value: unknown) => {
                  const choice = items.find(([id]) => id === value)
                  if (choice) onChange({ ...settings, [key]: choice[0] })
                }}
              >
                {items.map(([value, text]) => (
                  <MenuRadioItem key={value} value={value}>
                    {text}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuSubPopup>
          </MenuSub>
        ))}
        <MenuSeparator />
        <MenuCheckboxItem
          variant="switch"
          checked={settings.overflow === "wrap"}
          onCheckedChange={(checked) => onChange({ ...settings, overflow: checked ? "wrap" : "scroll" })}
        >
          Wrap long lines
        </MenuCheckboxItem>
        {toggles.map(([key, label, invert]) => (
          <MenuCheckboxItem
            key={key}
            variant="switch"
            checked={settings[key] !== invert}
            onCheckedChange={(checked) => onChange({ ...settings, [key]: checked !== invert })}
          >
            {label}
          </MenuCheckboxItem>
        ))}
        <MenuSeparator />
        <MenuItem onClick={() => onChange(defaults)}>Reset view</MenuItem>
      </MenuPopup>
    </Menu>
  )
}
