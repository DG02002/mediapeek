import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"
import { MEDIAPEEK_PROBLEM_MESSAGE } from "@mediapeek/shared/constants"
import { useCallback, useMemo, useState } from "react"

import { toast } from "~/components/notifications"
import { describeOutput } from "~/features/settings/media-view-preference"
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
  inlineStatus?: boolean
}

export function useMediaActions({
  reportId,
  data,
  url,
  session,
  requestTurnstileToken,
  inlineStatus = false,
}: UseMediaActionsProps) {
  const [pending, setPending] = useState<ReadonlyArray<{ readonly status: string }>>([])
  const track = useCallback(async <T>(status: string, task: Promise<T>) => {
    const entry = { status }
    setPending((current) => [...current, entry])
    try {
      return await task
    } finally {
      setPending((current) => current.filter((other) => other !== entry))
    }
  }, [])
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
        const toastId = inlineStatus
          ? undefined
          : toast.loading(`Loading ${describeOutput(format)}…`, {
              description:
                "This version isn’t saved yet, so MediaPeek is reading the original link again to create it.",
            })
        try {
          content = await track(`Loading ${label}`, session.output(format, requestTurnstileToken))
          if (toastId !== undefined) toast.dismiss(toastId)
        } catch (error) {
          const message = error instanceof Error ? error.message : MEDIAPEEK_PROBLEM_MESSAGE
          clientLog.error({ event: "media_format_generation_failed", format, error: message })
          toast.error(`Couldn’t load ${describeOutput(format)}`, { id: toastId, description: message })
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
    [data, inlineStatus, requestTurnstileToken, session, track]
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
      void safeClipboardWrite(contentPromise, triggerSuccess, (err) => {
        clientLog.error({ event: "media_copy_failed", format, error: err instanceof Error ? err.message : String(err) })
        if (err !== noContentError) {
          toast.error("Couldn’t copy", { description: CLIPBOARD_ACCESS_BLOCKED_MESSAGE })
        }
      })
    },
    [fetchContent]
  )
  const getShareUrl = useCallback(
    async (format: AnalysisOutputId, label: string) => {
      const content = await fetchContent(format, label)
      if (content === null) return null
      try {
        return await shareLink(reportId, url, format, content, sharedUrls, async () => {
          const toastId = inlineStatus
            ? undefined
            : toast.loading("Creating a share link…", {
                description: "Your browser encrypts the report, then uploads it to PrivateBin.",
              })
          try {
            return (await track(`Uploading ${label}`, uploadToPrivateBin(content))).url
          } finally {
            if (toastId !== undefined) toast.dismiss(toastId)
          }
        })
      } catch (error) {
        clientLog.error({
          event: "media_report_share_failed",
          format,
          error: error instanceof Error ? error.name : "Unknown error",
        })
        toast.error("Couldn’t create the share link", {
          description:
            error instanceof Error && error.name === "PrivateBinRejection"
              ? `PrivateBin, the service that stores shared reports, refused the upload: ${error.message}`
              : "PrivateBin, the service that stores shared reports, didn’t accept the upload. Your report is still saved here. Wait a few minutes, then try again.",
        })
        return null
      }
    },
    [fetchContent, inlineStatus, sharedUrls, reportId, track, url]
  )
  return { handleCopy, getShareUrl, status: pending.at(-1)?.status }
}
