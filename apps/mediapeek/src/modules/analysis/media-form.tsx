import { ArrowRight02Icon, ClipboardIcon } from "@hugeicons/core-free-icons"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import type { ClipboardEvent, SyntheticEvent } from "react"

import { ErrorAlert } from "~/components/error-alert"
import { Button } from "~/components/ui/button"
import { Icon } from "~/components/ui/icon"
import { InputGroup, InputGroupAddon, InputGroupInput } from "~/components/ui/input-group"
import { ClipboardPermissionDialog } from "~/modules/analysis/clipboard-permission-dialog"
import { useAnalysis } from "~/modules/analysis/use-analysis"
import { useClipboardUrl } from "~/modules/analysis/use-clipboard-url"

const getFormString = (formData: FormData, name: string) => {
  const value = formData.get(name)
  return typeof value === "string" ? value : null
}

export function MediaForm() {
  const navigate = useNavigate()
  const { analysisStore, requestTurnstileToken: requestAnalysisToken } = useAnalysis()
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
  const startAnalysis = (url: string, turnstileToken?: string) => {
    const outcome = analysisStore.add(url, turnstileToken, requestAnalysisToken)
    if (outcome.kind !== "error") {
      setInputValue("")
      setFormError(null)
      void navigate({ to: "/app/item/$itemId", params: { itemId: outcome.itemId } })
      return
    }
    setFormError(outcome.message)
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
    startAnalysis(url)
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
    <form onSubmit={onSubmit} className="flex w-full flex-col gap-4" noValidate>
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
        <ErrorAlert id="media-url-error" title="Analysis could not start">
          {formError}
        </ErrorAlert>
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
              size="icon-xs"
            >
              <Icon icon={ClipboardIcon} />
            </Button>
          )}
          <Button
            type="submit"
            size="icon-xs"
            variant="default"
            disabled={!inputValue.trim()}
            title="Analyze URL"
            aria-label="Analyze URL"
          >
            <Icon icon={ArrowRight02Icon} />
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
  )
}
