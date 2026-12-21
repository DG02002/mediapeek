import { useLocation } from "@tanstack/react-router"

import { Button } from "~/components/ui/button"
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "~/components/ui/menu"

import { sampleIds } from "./sample-ids"

const cases = [
  ["Recent reports", "/app"],
  ["Completed analysis", `/app/item/${sampleIds.stream}`],
  ["Archive warnings", `/app/item/${sampleIds.warnings}`],
  ["Analysis in progress", `/app/item/${sampleIds.progress}`],
  ["Analysis failed", `/app/item/${sampleIds.upstream}`],
  ["Rate limited", `/app/item/${sampleIds.limited}`],
  ["No saved reports", "/app?demo=empty"],
  ["Storage error", "/app?demo=storage"],
  ["Report not found", `/app/item/${sampleIds.missing}`],
  ["Corrupt JSON", `/app/item/${sampleIds.corrupt}`],
  ["Text request returned no content", `/app/item/${sampleIds.studio}?demo=empty-text`],
  ["Partial report · text loading", `/app/item/${sampleIds.stream}?demo=loading-text`],
  ["Partial report · text retry", `/app/item/${sampleIds.stream}?demo=text-error`],
  ["Compare reports", "/app/compare"],
  ["5,000 changed lines", "/app/compare?demo=large-diff&format=text"],
  ["Identical reports", "/app/compare?demo=identical"],
  ["Only one report", "/app/compare?demo=one"],
  ["Compare · text not cached", "/app/compare?demo=missing&format=text"],
  ["Page error", "/app?demo=page-error"],
  ["Not found", "/missing"],
] as const
export function SeedControls({ reset }: { reset: () => void }) {
  const { pathname, searchStr } = useLocation()
  const search = new URLSearchParams(searchStr)
  if (search.get("demo") === "loading") search.delete("demo")
  const current = cases.find(([, url]) => {
    const target = new URL(url, location.origin)
    return target.pathname === pathname && target.searchParams.get("demo") === search.get("demo")
  })
  const label = current?.[0] ?? (pathname === "/app/item/" + sampleIds.archive ? "Archive report" : "Media report")
  return (
    <div className="mb-3 mr-3 self-end lg:fixed lg:right-4 lg:bottom-20 lg:z-40 lg:m-0">
      <Menu>
        <MenuTrigger render={<Button variant="outline" size="sm" />}>
          <span className="rounded-sm bg-warning/20 px-1 font-mono text-xs text-warning-foreground">DEV</span>
          {label}
        </MenuTrigger>
        <MenuPopup side="top" align="end" sideOffset={8}>
          {cases.map(([label, url]) => (
            <MenuItem
              aria-current={current?.[1] === url ? "page" : undefined}
              key={url}
              onClick={() => location.assign(url)}
            >
              {label}
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuItem variant="destructive" onClick={reset}>
            Reset demo reports
          </MenuItem>
        </MenuPopup>
      </Menu>
    </div>
  )
}
