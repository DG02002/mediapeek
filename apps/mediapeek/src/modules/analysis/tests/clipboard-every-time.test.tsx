import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { MediaForm } from "../media-form"

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }))
vi.mock("../use-analysis", () => ({ useAnalysis: () => ({ snapshot: { items: [] } }) }))

const history = { isLoading: false, error: null, reports: [] }
const readText = vi.fn<() => Promise<string>>()

function renderWithoutRememberedAccess() {
  vi.stubGlobal("navigator", {
    clipboard: { readText },
    permissions: { query: () => Promise.reject(new TypeError("Type error")) },
  })
  render(<MediaForm history={history} />)
  expect(screen.queryByRole("button", { name: "Enable clipboard suggestions" })).toBeNull()
  return screen.findByRole("button", { name: "Paste from clipboard" })
}

afterEach(() => {
  vi.unstubAllGlobals()
  readText.mockReset()
})

it("pastes on click and never reads again when the visitor returns", async () => {
  const paste = await renderWithoutRememberedAccess()
  readText.mockResolvedValue(" https://example.org/movie.mp4\n")
  fireEvent.click(paste)
  const input = screen.getByRole("textbox", { name: "Media URL" })
  await waitFor(() => expect(input).toHaveValue("https://example.org/movie.mp4"))
  fireEvent.focus(window)
  fireEvent.focus(input)
  expect(readText).toHaveBeenCalledOnce()
  expect(paste).toBeVisible()
})

it("keeps the paste button without an error when the visitor dismisses the browser prompt", async () => {
  const paste = await renderWithoutRememberedAccess()
  const refused = Promise.reject(new DOMException("Denied", "NotAllowedError"))
  readText.mockReturnValue(refused)
  fireEvent.click(paste)
  await expect(refused).rejects.toThrow("Denied")
  expect(paste).toBeVisible()
  expect(screen.queryByRole("alertdialog")).toBeNull()
  expect(screen.queryByRole("alert")).toBeNull()
})
