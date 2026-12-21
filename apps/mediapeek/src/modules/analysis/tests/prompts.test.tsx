import { fireEvent, render, screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"

import { ClipboardPermissionDialog } from "../clipboard-permission-dialog"
import { TurnstileTokenDialog } from "../turnstile-token-dialog"
import { useTurnstileVerification } from "../use-turnstile-verification"

vi.mock("~/components/turnstile-widget", () => ({ TurnstileWidget: () => null }))

it("dismisses the clipboard prompt without requesting permission", () => {
  const allow = vi.fn()
  const change = vi.fn<(open: boolean) => void>()
  render(<ClipboardPermissionDialog open clipboardPermission="prompt" onAllow={allow} onOpenChange={change} />)
  expect(screen.getByRole("alertdialog", { name: "Paste links faster" })).toBeVisible()
  expect(screen.queryByRole("button", { name: "Close" })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Not now" }))
  expect(change.mock.calls[0]?.[0]).toBe(false)
  expect(allow).not.toHaveBeenCalled()
})

it("settles the security check when the visitor cancels", async () => {
  const result = Promise.withResolvers<string | null>()
  const cancel = vi.fn()
  function Challenge() {
    const verification = useTurnstileVerification()
    return (
      <>
        <button type="button" onClick={() => result.resolve(verification.requestToken("test"))}>
          Start
        </button>
        <TurnstileTokenDialog verification={verification} onCancel={cancel} />
      </>
    )
  }
  render(<Challenge />)
  fireEvent.click(screen.getByText("Start"))
  expect(screen.getByRole("alertdialog", { name: "Verify Before Analysis" })).toBeVisible()
  expect(screen.queryByRole("button", { name: "Close" })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
  await expect(result.promise).resolves.toBeNull()
  expect(cancel).toHaveBeenCalledOnce()
})
