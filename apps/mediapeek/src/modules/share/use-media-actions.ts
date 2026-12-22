import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"
import { useCallback, useMemo } from "react"

import { toast } from "~/components/notifications"
import { clientLog } from "~/lib/client-logger"
import { CLIPBOARD_ACCESS_BLOCKED_MESSAGE, safeClipboardWrite } from "~/lib/clipboard"
import { triggerSuccess } from "~/lib/haptic"
import type { AnalysisSession } from "~/modules/analysis/analysis-session"
import type { SharedLink } from "~/modules/reports/report-storage"

import { uploadToPrivateBin } from "./privatebin"
import { shareLink } from "./share-link"

interface UseMediaActionsProps {
  reportId?: string
  data: Partial<Record<string, string>>
  url: string
  session?: Pick<AnalysisSession, "output">
  requestTurnstileToken?: () => Promise<string | null>
}

export function useMediaActions({ reportId, data, url, session, requestTurnstileToken }: UseMediaActionsProps) {
  const sharedUrls = useMemo(
    () => ({ reportId, session, url, links: new Map<AnalysisOutputId, SharedLink>() }),
    [reportId, session, url]
  ).links
  const fetchContent = useCallback(
    async (format: AnalysisOutputId, label: string) => {
      const { [format]: initialContent } = data
      let content: string | null = initialContent ?? null
      if (content === null) {
        if (!session) return null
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
          toast.error(`Unable to Generate ${label}`, { id: toastId, description: "Try again in a moment." })
          return null
        }
      }
      if ((format === "json" || format === "normalJson") && content) {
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
          toast.success("Copied to Clipboard", { description: `${label} data was copied.`, duration: 2000 })
        },
        (err) => {
          clientLog.error({
            event: "media_copy_failed",
            format,
            error: err instanceof Error ? err.message : String(err),
          })
          if (err !== noContentError) {
            toast.error("Copy Failed", { description: CLIPBOARD_ACCESS_BLOCKED_MESSAGE })
          }
        }
      )
    },
    [fetchContent]
  )
  const getShareUrl = useCallback(
    async (format: AnalysisOutputId, label: string) => {
      const content = await fetchContent(format, label)
      if (content === null) return null
      try {
        return await shareLink(reportId, url, format, content, sharedUrls, async () => {
          const toastId = toast.loading(`Encrypting and uploading ${label}…`)
          try {
            return (await uploadToPrivateBin(content)).url
          } finally {
            toast.dismiss(toastId)
          }
        })
      } catch (error) {
        clientLog.error({
          event: "media_report_share_failed",
          format,
          error: error instanceof Error ? error.name : "Unknown error",
        })
        toast.error("Unable to Upload", {
          description:
            error instanceof Error && error.name === "PrivateBinRejection"
              ? error.message
              : "Could not upload to PrivateBin. Try again in a moment.",
        })
        return null
      }
    },
    [fetchContent, sharedUrls, reportId, url]
  )
  return { handleCopy, getShareUrl }
}
