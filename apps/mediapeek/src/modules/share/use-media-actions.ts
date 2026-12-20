import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"
import { useCallback, useMemo } from "react"

import { toast } from "~/components/notifications"
import { useHapticFeedback } from "~/hooks/use-haptic"
import { clientLog } from "~/lib/client-logger"
import { CLIPBOARD_ACCESS_BLOCKED_MESSAGE, safeClipboardWrite } from "~/lib/clipboard"
import type { AnalysisSession } from "~/modules/analysis/analysis-session"

import { uploadToPrivateBin } from "./privatebin"

interface UseMediaActionsProps {
  data: Partial<Record<string, string>>
  url: string
  session: Pick<AnalysisSession, "output">
  requestTurnstileToken?: () => Promise<string | null>
}

export function useMediaActions({ data, url, session, requestTurnstileToken }: UseMediaActionsProps) {
  const sharedUrls = useMemo(() => ({ session, url, links: new Map<string, string>() }), [session, url]).links
  const { triggerSuccess } = useHapticFeedback()

  const fetchContent = useCallback(
    async (format: AnalysisOutputId, label: string) => {
      const { [format]: initialContent } = data

      let content: string | null = initialContent ?? null

      if (content === null) {
        const toastId = toast.loading(`Generating ${label}...`)

        try {
          content = await session.output(format, requestTurnstileToken)

          toast.dismiss(toastId)
        } catch (error) {
          clientLog.error({
            event: "media_format_generation_failed",
            format,
            error: error instanceof Error ? error.message : String(error),
          })
          toast.error(`Unable to Generate ${label}`, {
            id: toastId,
            description: "Try again in a moment.",
          })

          return null
        }
      }

      if (format === "json" && content) {
        try {
          const parsed: unknown = JSON.parse(content)

          return JSON.stringify(parsed, null, 2)
        } catch {
          return content
        }
      }

      return content
    },
    [data, requestTurnstileToken, session]
  )

  const handleCopy = useCallback(
    (format: AnalysisOutputId, label: string) => {
      const noContentError = new Error("No content found")

      const contentPromise = fetchContent(format, label).then((content: string | null) => {
        if (content === null) {
          throw noContentError
        }

        return content
      })

      void safeClipboardWrite(
        contentPromise,
        () => {
          triggerSuccess()
          toast.success("Copied to Clipboard", {
            description: `${label} data was copied.`,
            duration: 2000,
          })
        },
        (err) => {
          clientLog.error({
            event: "media_copy_failed",
            format,
            error: err instanceof Error ? err.message : String(err),
          })

          if (err !== noContentError) {
            toast.error("Copy Failed", {
              description: CLIPBOARD_ACCESS_BLOCKED_MESSAGE,
            })
          }
        }
      )
    },
    [fetchContent, triggerSuccess]
  )

  const getShareUrl = useCallback(
    async (format: AnalysisOutputId, label: string) => {
      const cached = sharedUrls.get(format)
      if (cached) {
        return cached
      }

      const content = await fetchContent(format, label)

      if (content === null) {
        return null
      }

      const toastId = toast.loading(`Encrypting and Uploading ${label}...`)

      try {
        const { url: newUrl } = await uploadToPrivateBin(content)
        sharedUrls.set(format, newUrl)
        toast.dismiss(toastId)

        return newUrl
      } catch (error) {
        clientLog.error({
          event: "media_report_share_failed",
          format,
          error: error instanceof Error ? error.message : String(error),
        })
        toast.error("Unable to Upload", {
          id: toastId,
          description: "Could not upload to PrivateBin. Try again in a moment.",
        })
        return null
      }
    },
    [fetchContent, sharedUrls]
  )

  return { handleCopy, getShareUrl }
}
