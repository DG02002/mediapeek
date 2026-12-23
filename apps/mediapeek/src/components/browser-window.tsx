import {
  Add01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Copy01Icon,
  Share03Icon,
  SidebarLeftIcon,
  SquareLock02Icon,
} from "@hugeicons/core-free-icons"
import type { ReactNode } from "react"

import { Icon } from "~/components/ui/icon"

export function BrowserWindow({ address, children }: { address: string; children: ReactNode }) {
  return (
    <div className="report-frame sample-frame browser-window mt-4">
      <div className="browser-bar">
        <div aria-hidden="true">
          <span className="traffic-lights">
            <i />
            <i />
            <i />
          </span>
          <Icon icon={SidebarLeftIcon} className="ms-2 size-4.5" />
          <Icon icon={ArrowLeft01Icon} className="size-4.5" />
          <Icon icon={ArrowRight01Icon} className="size-4.5" />
        </div>
        <span className="browser-address">
          <Icon icon={SquareLock02Icon} className="size-3.5 shrink-0" />
          <span className="truncate">
            <span className="max-sm:hidden">https://</span>
            {address}
          </span>
        </span>
        <div aria-hidden="true">
          <Icon icon={Share03Icon} className="size-4.5" />
          <Icon icon={Add01Icon} className="size-4.5" />
          <Icon icon={Copy01Icon} className="size-4.5" />
        </div>
      </div>
      {children}
    </div>
  )
}
