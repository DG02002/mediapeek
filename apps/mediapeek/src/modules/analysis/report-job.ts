import { MEDIAPEEK_PROBLEM_MESSAGE } from "@mediapeek/shared/constants"
import { extractFilenameFromUrl } from "@mediapeek/shared/filename"

import { toast } from "~/components/notifications"
import { triggerCreativeSuccess, triggerError } from "~/lib/haptic"
import { parseMediaReport } from "~/modules/reports/media-report"
import { changeReport, readStoredReport, reportStorageStore } from "~/modules/reports/report-storage"
import type { StoredReport } from "~/modules/reports/report-storage"

import type { AnalysisResult } from "./analysis-session"

export interface ReportJob {
  id: string
  url: string
  mode: "new" | "retry" | "recover" | "refresh"
  signal: AbortSignal
  failureTiming?: () => Partial<Pick<StoredReport, "timings" | "failedStep" | "filename">> | undefined
  analyze: () => Promise<AnalysisResult>
}

function claim(job: ReportJob, current: StoredReport | undefined, locked: boolean): StoredReport | undefined {
  const { id, url, mode, signal } = job
  if (signal.aborted) return
  const now = Date.now()
  if (mode === "new") {
    if (current) return
  } else {
    if (!current || current.sourceUrl !== url) return
    if (mode === "recover") {
      if (current.status !== "analyzing") return
      const age = now - current.updatedAt
      if (!locked || current.recoveryCount >= 1 || age < 0 || age > 5 * 60_000) {
        return {
          ...current,
          status: "interrupted",
          updatedAt: now,
          failure:
            "The analysis stopped before it finished, usually because the page was closed. This isn’t a problem with your link. Select Resume analysis to start again.",
        }
      }
    } else if (mode === "refresh") {
      if (current.status !== "done") return
    } else if (current.status !== "error" && current.status !== "interrupted" && current.status !== "queued") return
  }
  return {
    id,
    sourceUrl: url,
    filename: current?.filename ?? extractFilenameFromUrl(url),
    analyzedAt: new Date(now).toISOString(),
    outputs: {},
    status: "analyzing",
    updatedAt: now,
    recoveryCount: mode === "recover" ? 1 : 0,
  }
}

export async function runReportJob(job: ReportJob) {
  const { id, url, signal } = job
  async function execute(locked: boolean) {
    const previous = job.mode === "refresh" ? await readStoredReport(id) : undefined
    const started =
      job.mode === "refresh"
        ? claim(job, previous, locked)
        : await changeReport(id, (current) => claim(job, current, locked))
    if (!started) {
      await reportStorageStore.list()
      return
    }
    if (job.signal.aborted || started.status !== "analyzing") return
    let result: StoredReport
    try {
      const analysis = await job.analyze()
      if (signal.aborted) return
      const parsed = parseMediaReport({ json: analysis.outputs.json ?? "", sourceUrl: url })
      if (previous && !parsed.ok) throw new Error(MEDIAPEEK_PROBLEM_MESSAGE)
      result = {
        ...started,
        status: "done",
        filename: parsed.ok ? parsed.report.file.displayName : started.filename,
        outputs: analysis.outputs,
        ...(analysis.timings ? { timings: analysis.timings } : null),
        ...(analysis.warnings ? { warnings: analysis.warnings } : null),
      }
    } catch (error) {
      if (signal.aborted) return
      if (previous) {
        toast.error("Couldn’t refresh. Your saved report hasn’t changed.", {
          description: error instanceof Error ? error.message : MEDIAPEEK_PROBLEM_MESSAGE,
        })
        return
      }
      result = {
        ...started,
        ...job.failureTiming?.(),
        status: "error",
        failure: error instanceof Error ? error.message : MEDIAPEEK_PROBLEM_MESSAGE,
      }
    }
    const saved = await changeReport(id, (current) => {
      if (previous) {
        if (
          signal.aborted ||
          current?.status !== "done" ||
          current.sourceUrl !== url ||
          current.updatedAt !== previous.updatedAt
        ) {
          return
        }
        return { ...result, sharedLinks: current.sharedLinks, updatedAt: Date.now() }
      }
      if (
        signal.aborted ||
        current?.status !== "analyzing" ||
        current.updatedAt !== started.updatedAt ||
        current.recoveryCount !== started.recoveryCount
      ) {
        return
      }
      return { ...result, updatedAt: Date.now() }
    })
    if (saved?.status === "done") {
      triggerCreativeSuccess()
      if (previous) toast.success("Metadata refreshed.")
    }
    if (saved?.status === "error") triggerError()
  }
  let locks: LockManager | undefined
  try {
    locks = navigator.locks
  } catch {
    locks = undefined
  }
  if (!locks) return execute(false)
  const attempt = { entered: false }
  try {
    await locks.request("mediapeek:job:" + id, { ifAvailable: true }, async (lock) => {
      attempt.entered = true
      if (!lock) {
        await reportStorageStore.list()
        return
      }
      await execute(true)
    })
  } catch (error) {
    if (attempt.entered) throw error
    await execute(false)
  }
}
