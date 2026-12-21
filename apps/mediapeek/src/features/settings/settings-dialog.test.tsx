import { fireEvent, render, screen } from "@testing-library/react"
import { expect, it } from "vitest"

import { ThemeProvider } from "~/components/theme-provider"

import { SettingsDialog } from "./settings-dialog"

it("switches the theme from the settings select", () => {
  render(
    <ThemeProvider>
      <SettingsDialog />
    </ThemeProvider>
  )
  fireEvent.click(screen.getByRole("button", { name: "Settings" }))
  const theme = screen.getByRole("combobox", { name: "Theme" })
  fireEvent.click(theme)
  const dark = screen.getByRole("option", { name: "Dark" })
  fireEvent.pointerDown(dark, { pointerType: "mouse" })
  fireEvent.click(dark)
  expect(theme).toHaveTextContent("Dark")
  expect(document.documentElement).toHaveClass("dark")
})

it("remembers the selected MediaInfo view across settings sessions", () => {
  const settings = (
    <ThemeProvider>
      <SettingsDialog />
    </ThemeProvider>
  )
  const { unmount } = render(settings)
  fireEvent.click(screen.getByRole("button", { name: "Settings" }))
  const view = screen.getByRole("combobox", { name: "Default MediaInfo view" })
  expect(view).toHaveTextContent("Default")
  fireEvent.click(view)
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Default", "JSON", "Text"])
  const json = screen.getByRole("option", { name: "JSON" })
  fireEvent.pointerDown(json, { pointerType: "mouse" })
  fireEvent.click(json)
  unmount()
  render(settings)
  fireEvent.click(screen.getByRole("button", { name: "Settings" }))
  expect(screen.getByRole("combobox", { name: "Default MediaInfo view" })).toHaveTextContent("JSON")
  localStorage.removeItem("mediaView")
})
