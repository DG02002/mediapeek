import { AlertCircleIcon, ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import type { ClipboardEvent, SyntheticEvent } from "react"

import { Alert, AlertTitle, AlertDescription } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import { Icon } from "~/components/ui/icon"
import { InputGroup, InputGroupAddon, InputGroupInput } from "~/components/ui/input-group"
import { ClipboardAccessIcon } from "~/modules/analysis/clipboard-access-icon"
import { ClipboardPermissionDialog } from "~/modules/analysis/clipboard-permission-dialog"
import { useAnalysisQueue } from "~/modules/analysis/use-analysis-queue"
import { useClipboardUrl } from "~/modules/analysis/use-clipboard-url"

const getFormString = (formData: FormData, name: string) => {
  const value = formData.get(name)
  return typeof value === "string" ? value : null
}

export function MediaForm() {
  const navigate = useNavigate()
  const { queue, requestTurnstileToken: requestQueueTurnstileToken } = useAnalysisQueue()
  const [formError, setFormError] = useState<string | null>(null)
  const [inputValue, setInputValue] = useState("")
  const [isClipboardDialogOpen, setIsClipboardDialogOpen] = useState(false)
  const {
    clipboardUrl,
    clipboardPermission,
    ignoreClipboard,
    checkClipboard,
    isClipboardApiSupported,
    requestClipboardAccess,
  } = useClipboardUrl(undefined)
  const enqueueUrl = (url: string, turnstileToken?: string) => {
    const outcome = queue.add(url, turnstileToken, requestQueueTurnstileToken).at(0)
    if (outcome?.kind === "queued") {
      setInputValue("")
      setFormError(null)
      void navigate({ to: "/app/item/$itemId", params: { itemId: outcome.itemId } })
      return
    }
    if (outcome?.kind === "duplicate") {
      setInputValue("")
      void navigate({ to: "/app/item/$itemId", params: { itemId: outcome.itemId } })
      return
    }
    setFormError(outcome?.kind === "error" ? outcome.message : "Enter a media URL.")
  }
  const submitUrl = (rawUrl: string) => {
    const url = rawUrl.trim()
    if (!url) {
      setFormError("Enter a media URL.")
      return
    }
    if (url.split(/\r?\n/u).filter(Boolean).length > 1) {
      setFormError("Analyze one URL at a time.")
      return
    }
    enqueueUrl(url)
  }
  const onSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()
    submitUrl(getFormString(new FormData(event.currentTarget), "url") ?? "")
  }
  const handleInputPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData("text/plain")
    if (!text.includes("\n")) return
    event.preventDefault()
    setFormError("Analyze one URL at a time.")
  }
  return (
    <div className="mb-8 flex w-full flex-col">
      <div className="relative w-full">
        <div className="relative z-10 space-y-8">
          <form onSubmit={onSubmit} className="relative flex flex-col gap-4" noValidate>
            {clipboardUrl && (
              <Button
                variant="secondary"
                type="button"
                onClick={() => {
                  const url = clipboardUrl
                  ignoreClipboard()
                  submitUrl(url)
                }}
              >
                <span className="min-w-0 truncate">{clipboardUrl}</span>
              </Button>
            )}
            {formError && (
              <div className="mb-4 opacity-100 transition-all duration-200 starting:opacity-0">
                <Alert id="media-url-error" variant="error">
                  <Icon icon={AlertCircleIcon} size={16} />
                  <AlertTitle>Analysis could not start</AlertTitle>
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              </div>
            )}
            <label htmlFor="media-url" className="sr-only">
              Media URL
            </label>
            <InputGroup>
              <InputGroupInput
                id="media-url"
                name="url"
                placeholder="https://example.com/video"
                autoComplete="off"
                inputMode="url"
                enterKeyHint="done"
                value={inputValue}
                onChange={(event) => {
                  setFormError(null)
                  setInputValue(event.currentTarget.value)
                }}
                onFocus={() => {
                  if (isClipboardApiSupported) {
                    void checkClipboard()
                  }
                }}
                onPaste={handleInputPaste}
                aria-describedby={formError ? "media-url-error" : undefined}
                aria-invalid={formError ? true : undefined}
              />
              <InputGroupAddon align="inline-end">
                {(clipboardPermission === "prompt" || clipboardPermission === "denied") && (
                  <Button
                    type="button"
                    onClick={() => setIsClipboardDialogOpen(true)}
                    title="Enable clipboard suggestions"
                    aria-label="Enable clipboard suggestions"
                    variant="ghost"
                    size="icon-sm"
                  >
                    <ClipboardAccessIcon className="size-6" />
                  </Button>
                )}
                <Button
                  type="submit"
                  size="icon-sm"
                  variant="default"
                  disabled={!inputValue.trim()}
                  title="Analyze URL"
                  aria-label="Analyze URL"
                >
                  <Icon icon={ArrowRight02Icon} strokeWidth={2} className="size-6" />
                </Button>
              </InputGroupAddon>
            </InputGroup>
            <ClipboardPermissionDialog
              clipboardPermission={clipboardPermission}
              open={isClipboardDialogOpen}
              onAllow={requestClipboardAccess}
              onOpenChange={setIsClipboardDialogOpen}
            />
          </form>
        </div>
      </div>
    </div>
  )
}
