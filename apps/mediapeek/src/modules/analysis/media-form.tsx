import { AiContentGenerator01Icon, ArrowRight02Icon, ClipboardTypeIcon } from "@hugeicons/core-free-icons"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import type { ClipboardEvent, SyntheticEvent } from "react"

import { ErrorAlert } from "~/components/error-alert"
import { Button } from "~/components/ui/button"
import { Icon } from "~/components/ui/icon"
import { InputGroup, InputGroupAddon, InputGroupInput } from "~/components/ui/input-group"
import { normalizeUrl } from "~/modules/analysis/analysis-store"
import { ClipboardPermissionDialog } from "~/modules/analysis/clipboard-permission-dialog"
import { useAnalysis } from "~/modules/analysis/use-analysis"
import { useClipboardUrl } from "~/modules/analysis/use-clipboard-url"
import type { StoredReportsSnapshot } from "~/modules/reports/report-storage"

const getFormString = (formData: FormData, name: string) => {
  const value = formData.get(name)
  return typeof value === "string" ? value : null
}

function ClipboardIcon() {
  return (
    <span className="clipboard-icon shimmer-color-blue-500/60">
      <Icon icon={AiContentGenerator01Icon} className="size-6" />
      <Icon icon={AiContentGenerator01Icon} className="size-6" />
    </span>
  )
}

export function MediaForm({ history }: { history: StoredReportsSnapshot }) {
  const navigate = useNavigate()
  const { snapshot, analysisStore, requestTurnstileToken: requestAnalysisToken } = useAnalysis()
  const [formError, setFormError] = useState<string | null>(null)
  const [inputValue, setInputValue] = useState("")
  const [leaving, setLeaving] = useState<{ from: "input" | "suggestion"; url: string }>()
  const [isClipboardDialogOpen, setIsClipboardDialogOpen] = useState(() => {
    if (import.meta.env.DEV && import.meta.env.VITE_DEV_SEED === "1" && typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("demo") === "clipboard-dialog"
    }
    return false
  })
  const {
    clipboardUrl,
    clipboardPermission,
    ignoreClipboard,
    checkClipboard,
    isClipboardApiSupported,
    pasteFromClipboard,
    requestClipboardAccess,
  } = useClipboardUrl()
  const hasInput = Boolean(inputValue.trim())
  const candidate = clipboardUrl && normalizeUrl(clipboardUrl)
  const showSuggestion =
    candidate &&
    !history.isLoading &&
    normalizeUrl(inputValue) !== candidate &&
    !snapshot.items.some((item) => normalizeUrl(item.url) === candidate) &&
    !history.reports.some((report) => normalizeUrl(report.sourceUrl) === candidate)
  const suggestion =
    leaving?.from === "suggestion" ? leaving.url : clipboardUrl && showSuggestion ? clipboardUrl : undefined
  const startAnalysis = (url: string, from: "input" | "suggestion") => {
    const outcome = analysisStore.add(url, undefined, requestAnalysisToken)
    if (outcome.kind !== "error") {
      setLeaving({ from, url })
      setFormError(null)
      void navigate({ to: "/app/item/$itemId", params: { itemId: outcome.itemId }, viewTransition: true })
      return
    }
    setFormError(outcome.message)
  }
  const submitUrl = (rawUrl: string, from: "input" | "suggestion") => {
    const url = rawUrl.trim()
    if (!url) {
      setFormError("Enter a link to a media file.")
      return
    }
    if (url.split(/\r?\n/u).filter(Boolean).length > 1) {
      setFormError("MediaPeek analyzes one link at a time. Enter a single link.")
      return
    }
    startAnalysis(url, from)
  }
  const onSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()
    submitUrl(getFormString(new FormData(event.currentTarget), "url") ?? "", "input")
  }
  const handlePasteButton = async () => {
    const text = (await pasteFromClipboard())?.trim()
    if (!text) return
    if (text.includes("\n")) {
      setFormError("MediaPeek analyzes one link at a time. Enter a single link.")
      return
    }
    setFormError(null)
    setInputValue(text)
  }
  const handleInputPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData("text/plain")
    if (!text.includes("\n")) return
    event.preventDefault()
    setFormError("MediaPeek analyzes one link at a time. Enter a single link.")
  }
  return (
    <form
      onSubmit={onSubmit}
      data-leaving={leaving?.from}
      className="media-url-form flex w-full flex-col gap-1 [&_input]:h-12.5 [&_input]:text-base [&_input]:placeholder:text-base sm:[&_input]:h-11.5"
      noValidate
    >
      <div className="flex h-7 min-w-0 flex-col sm:h-6">
        {suggestion && (
          <button
            className="flex h-full min-w-0 cursor-pointer items-center rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
            aria-label={`Analyze ${suggestion}`}
            type="button"
            onClick={() => {
              ignoreClipboard()
              submitUrl(suggestion, "suggestion")
            }}
          >
            <span className="shimmer shimmer-color-blue-500/60 min-w-0 truncate text-base font-normal">
              {suggestion}
            </span>
          </button>
        )}
      </div>
      {formError && (
        <div className="pb-2">
          <ErrorAlert id="media-url-error" title="Analysis could not start">
            {formError}
          </ErrorAlert>
        </div>
      )}
      <label htmlFor="media-url" className="sr-only">
        Media URL
      </label>
      <InputGroup>
        <InputGroupInput
          id="media-url"
          name="url"
          placeholder="Paste a media URL"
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
          <div className="-me-1 flex">
            {clipboardPermission === "every-time" && (
              <Button
                type="button"
                onClick={() => void handlePasteButton()}
                title="Paste from clipboard"
                aria-label="Paste from clipboard"
                variant="ghost"
                size="icon-xl"
                className="size-9 sm:size-9"
              >
                <Icon icon={ClipboardTypeIcon} className="size-6" />
              </Button>
            )}
            {(clipboardPermission === "prompt" || clipboardPermission === "denied") && (
              <Button
                type="button"
                onClick={() => setIsClipboardDialogOpen(true)}
                title="Enable clipboard suggestions"
                aria-label="Enable clipboard suggestions"
                variant="ghost"
                size="icon-xl"
                className="size-9 sm:size-9"
              >
                <ClipboardIcon />
              </Button>
            )}
            <Button
              type="submit"
              size="icon-xl"
              variant="ghost"
              className="size-9 sm:size-9"
              disabled={!hasInput}
              title="Analyze URL"
              aria-label="Analyze URL"
            >
              <Icon icon={ArrowRight02Icon} className="size-6" />
            </Button>
          </div>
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
