import type { AnalysisOutputId } from "@mediapeek/shared/analysis-output-formats"

import { changeReport, readStoredReport } from "~/modules/reports/report-storage"
import type { SharedLink } from "~/modules/reports/report-storage"

const week = 7 * 24 * 60 * 60 * 1000
const pending = new Map<string, Promise<SharedLink>>()

export async function shareLink(
  reportId: string | undefined,
  sourceUrl: string,
  format: AnalysisOutputId,
  content: string,
  local: Map<AnalysisOutputId, SharedLink>,
  upload: () => Promise<string>
) {
  const bytes = new TextEncoder().encode(content)
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).toHex()
  const cached = local.get(format)
  if (cached?.digest === digest && cached.expiresAt > Date.now()) return cached.url

  async function resolveLink(): Promise<SharedLink> {
    if (reportId) {
      const row = await readStoredReport(reportId).catch(() => undefined)
      const link = row?.sourceUrl === sourceUrl ? row.sharedLinks?.[format] : undefined
      if (
        link?.digest === digest &&
        link.expiresAt > Date.now() &&
        typeof link.url === "string" &&
        link.url.startsWith("https://privatebin.net/?")
      ) {
        return link
      }
    }
    const expiresAt = Date.now() + week
    const link = { url: await upload(), digest, expiresAt }
    if (reportId) {
      await changeReport(reportId, (row) => {
        if (row?.status !== "done" || row.sourceUrl !== sourceUrl) return
        return { ...row, sharedLinks: { ...row.sharedLinks, [format]: link } }
      }).catch(() => undefined)
    }
    return link
  }

  const key = `mediapeek:share:${reportId}:${format}:${digest}`
  let task = reportId ? pending.get(key) : undefined
  if (!task) {
    let locks: LockManager | undefined
    try {
      locks = navigator.locks
    } catch {
      locks = undefined
    }
    task = reportId && locks ? locks.request(key, resolveLink) : resolveLink()
    if (reportId) pending.set(key, task)
  }
  try {
    const link = await task
    local.set(format, link)
    return link.url
  } finally {
    if (pending.get(key) === task) pending.delete(key)
  }
}
