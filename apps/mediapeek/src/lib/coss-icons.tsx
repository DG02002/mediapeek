import {
  Alert02Icon,
  AlertCircleIcon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
  Loading03Icon,
  UnfoldMoreIcon,
} from "@hugeicons/core-free-icons"
import type { ComponentProps } from "react"

import { Icon } from "~/components/ui/icon"

type Props = ComponentProps<typeof Icon>
function glyph(icon: Props["icon"]) {
  return function Glyph(props: Omit<Props, "icon">) {
    return <Icon icon={icon} {...props} />
  }
}
export const CircleAlertIcon = glyph(AlertCircleIcon)
export const TriangleAlertIcon = glyph(Alert02Icon)
export const CircleCheckIcon = glyph(CheckmarkCircle02Icon)
export const InfoIcon = glyph(InformationCircleIcon)
export const LoaderCircleIcon = glyph(Loading03Icon)
export const Loader2Icon = glyph(Loading03Icon)
export const XIcon = glyph(Cancel01Icon)
export const ChevronRightIcon = glyph(ArrowRight01Icon)
export const ChevronDownIcon = glyph(ArrowDown01Icon)
export const ChevronUpIcon = glyph(ArrowUp01Icon)
export const ChevronsUpDownIcon = glyph(UnfoldMoreIcon)
