import { useTheme } from "~/components/theme-provider"
import { RadioGroupPrimitive, RadioPrimitive } from "~/components/ui/radio-group"
import { SegmentedControl, SegmentedControlItem } from "~/components/ui/segmented-control"
import { startNativeViewTransition } from "~/lib/view-transition"

export function ModeToggle() {
  const { theme, setTheme } = useTheme()
  return (
    <SegmentedControl
      aria-label="Theme"
      size="sm"
      render={
        <RadioGroupPrimitive
          value={theme}
          onValueChange={(value) => {
            startNativeViewTransition(() => setTheme(value))
          }}
        />
      }
    >
      {(["light", "dark", "system"] as const).map((mode) => (
        <SegmentedControlItem key={mode} render={<RadioPrimitive.Root value={mode} />}>
          {mode === "system" ? "Auto" : mode === "dark" ? "Dark" : "Light"}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
