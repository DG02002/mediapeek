import type { FileDiffOptions } from "@pierre/diffs"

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
