import { Button } from "~/components/ui/button"
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "~/components/ui/menu"

const cases = [
  ["Queue and saved reports", "/app"],
  ["Loading reports", "/app?demo=loading"],
  ["No saved reports", "/app?demo=empty"],
  ["Storage error", "/app?demo=storage"],
  ["Report unavailable", "/app/item/missing"],
  ["Corrupt JSON", "/app/item/corrupt"],
  ["Empty text", "/app/item/seed-studio"],
  ["Unsaved text", "/app/item/seed-master?demo=missing"],
  ["Loading text", "/app/item/stream?demo=loading-text"],
  ["Text retry", "/app/item/stream?demo=text-error"],
  ["Multiple changes", "/app/compare"],
  ["Identical reports", "/app/compare?demo=identical"],
  ["Only one report", "/app/compare?demo=one"],
  ["No base report", "/app/compare?item=missing"],
  ["Missing format", "/app/compare?demo=missing&format=text"],
  ["Page error", "/app?demo=page-error"],
  ["Not found", "/missing"],
] as const
export function SeedControls({ reset }: { reset: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 p-2">
      <Menu>
        <MenuTrigger render={<Button variant="secondary" size="sm" />}>Preview state</MenuTrigger>
        <MenuPopup>
          {cases.map(([label, url]) => (
            <MenuItem key={url} onClick={() => location.assign(url)}>
              {label}
            </MenuItem>
          ))}
        </MenuPopup>
      </Menu>
      <Button variant="outline" size="sm" onClick={reset}>
        Reset demo reports and queue
      </Button>
    </div>
  )
}
