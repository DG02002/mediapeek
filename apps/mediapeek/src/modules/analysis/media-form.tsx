"use client"

import { AlertCircleIcon, ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import type { ClipboardEvent, SyntheticEvent } from "react"

import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Icon } from "~/components/ui/icon"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "~/components/ui/input-group"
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

  const { queue, requestTurnstileToken: requestQueueTurnstileToken } =
    useAnalysisQueue()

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
    const outcome = queue
      .add(url, turnstileToken, requestQueueTurnstileToken)
      .at(0)

    if (outcome?.kind === "queued") {
      setInputValue("")
      setFormError(null)
      void navigate({
        to: "/app/item/$itemId",
        params: { itemId: outcome.itemId },
      })

      return
    }

    if (outcome?.kind === "duplicate") {
      setInputValue("")
      void navigate({
        to: "/app/item/$itemId",
        params: { itemId: outcome.itemId },
      })

      return
    }

    setFormError(
      outcome?.kind === "error" ? outcome.message : "Enter a media URL."
    )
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

    if (!text.includes("\n")) {
      return
    }

    event.preventDefault()
    setFormError("Analyze one URL at a time.")
  }

  return (
    <div className="mb-8 flex w-full flex-col">
      <div className="relative w-full">
        <div className="relative z-10 space-y-8">
          <form
            onSubmit={onSubmit}
            className="relative flex flex-col gap-4"
            noValidate
          >
            <div
              inert={!clipboardUrl}
              className={`grid transition-all duration-200 motion-reduce:transition-none ${clipboardUrl ? "grid-rows-1 opacity-100" : "collapsed-row opacity-0"}`}
            >
              <div className="min-h-0 overflow-hidden">
                {clipboardUrl ? (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault()
                      const url = clipboardUrl

                      ignoreClipboard()
                      submitUrl(url)
                    }}
                    className="group w-full cursor-pointer rounded-md px-1 py-2 text-left"
                  >
                    <span className="shimmer shimmer-color-blue-500/60 shimmer-duration-900 shimmer-spread-24 block max-w-full truncate text-base font-normal text-primary">
                      {clipboardUrl}
                    </span>
                  </button>
                ) : null}
              </div>
            </div>

            {formError && (
              <div className="mb-4 translate-y-0 opacity-100 transition-all duration-200 starting:-translate-y-2 starting:opacity-0">
                <Alert id="media-url-error" variant="destructive">
                  <Icon icon={AlertCircleIcon} size={16} />
                  <AlertTitle>Analysis could not start</AlertTitle>
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              </div>
            )}

            <label htmlFor="media-url" className="sr-only">
              Media URL
            </label>
            <InputGroup className="h-13.5 w-full     sm:flex-1   ">
              <InputGroupInput
                id="media-url"
                name="url"
                placeholder="https://example.com/video"
                autoComplete="off"
                inputMode="url"
                enterKeyHint="done"
                value={inputValue}
                onChange={(event) => setInputValue(event.currentTarget.value)}
                onFocus={() => {
                  if (isClipboardApiSupported) {
                    void checkClipboard()
                  }
                }}
                onPaste={handleInputPaste}
                aria-describedby={formError ? "media-url-error" : undefined}
                aria-invalid={Boolean(formError)}
              />
              <InputGroupAddon align="inline-end">
                {(clipboardPermission === "prompt" ||
                  clipboardPermission === "denied") && (
                  <InputGroupButton
                    type="button"
                    onClick={() => setIsClipboardDialogOpen(true)}
                    title="Enable clipboard suggestions"
                    aria-label="Enable clipboard suggestions"
                    className="size-11     active:scale-96 "
                  >
                    <ClipboardAccessIcon className="size-6" />
                  </InputGroupButton>
                )}
                <InputGroupButton
                  type="submit"
                  size="icon-xs"
                  variant="default"
                  disabled={!inputValue.trim()}
                  title="Analyze URL"
                  aria-label="Analyze URL"
                  className="size-11 "
                >
                  <Icon
                    icon={ArrowRight02Icon}
                    strokeWidth={2}
                    className="size-6"
                  />
                </InputGroupButton>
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
