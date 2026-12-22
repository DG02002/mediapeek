import { useLocation } from "@tanstack/react-router"

import { Button } from "~/components/ui/button"
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "~/components/ui/menu"

import { sampleIds } from "./sample-ids"

const cases = [
  ["Recent", "/app"],
  ["Clipboard URL shimmer", "/app?demo=clipboard"],
  ["Clipboard permission dialog", "/app?demo=clipboard-dialog"],
  ["Completed analysis", `/app/item/${sampleIds.stream}`],
  ["Recent · long filenames", "/app?demo=long-names"],
  ["Compare · long filenames", "/app/compare?demo=long-names"],
  ["Long filename", `/app/item/${sampleIds.longName}`],
  ["Unbroken filename", `/app/item/${sampleIds.unbroken}`],
  ["Long filename · many badges", `/app/item/${sampleIds.manyBadges}`],
  ["Archive warnings", `/app/item/${sampleIds.warnings}`],
  ["Analysis in progress", `/app/item/${sampleIds.progress}`],
  ["Analysis animation", `/app/item/${sampleIds.progress}?demo=motion`],
  ["Failure and retry animation", `/app/item/${sampleIds.progress}?demo=motion-retry`],
  ["Analysis failed", `/app/item/${sampleIds.upstream}`],
  ["Rate limited", `/app/item/${sampleIds.limited}`],
  ["Empty history", "/app?demo=empty"],
  ["Storage error", "/app?demo=storage"],
  ["Nothing found", `/app/item/${sampleIds.missing}`],
  ["Corrupt JSON", `/app/item/${sampleIds.corrupt}`],
  ["Text request returned no content", `/app/item/${sampleIds.studio}?demo=empty-text`],
  ["Partial metadata · text loading", `/app/item/${sampleIds.stream}?demo=loading-text`],
  ["Partial metadata · text retry", `/app/item/${sampleIds.stream}?demo=text-error`],
  ["Compare", "/app/compare"],
  ["5,000 changed lines", "/app/compare?demo=large-diff&format=text"],
  ["Identical output", "/app/compare?demo=identical"],
  ["One file", "/app/compare?demo=one"],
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
  const label = current?.[0] ?? (pathname === "/app/item/" + sampleIds.archive ? "Archive details" : "Media details")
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
            Reset demo history
          </MenuItem>
        </MenuPopup>
      </Menu>
    </div>
  )
}
