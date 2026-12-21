import { createFileRoute, Link } from "@tanstack/react-router"

import { toast } from "~/components/notifications"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Spinner } from "~/components/ui/spinner"
import type { AnalysisQueueItem } from "~/modules/analysis/analysis-queue"
import { MediaForm } from "~/modules/analysis/media-form"
import { useAnalysisQueue } from "~/modules/analysis/use-analysis-queue"
import { ReportsSection } from "~/modules/reports/reports-section"

const queueItemStatus: Record<AnalysisQueueItem["status"], string> = {
  queued: "Queued",
  analyzing: "Analyzing",
  done: "Analysis complete",
  error: "Analysis failed",
}

const AnalysisQueueSection = () => {
  const { snapshot, queue, requestTurnstileToken } = useAnalysisQueue()
  if (snapshot.items.length === 0) return null
  return (
    <section aria-labelledby="analysis-queue-title" className="space-y-2">
      <h2 id="analysis-queue-title" className="font-heading text-2xl font-bold">
        Analysis queue
      </h2>
      <ul role="list" className="flex flex-col divide-y divide-border/70">
        {snapshot.items.map((item) => (
          <li
            key={item.id}
            className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
          >
            <Link
              to="/app/item/$itemId"
              params={{ itemId: item.id }}
              className="min-w-0 break-all text-sm font-medium text-primary underline underline-offset-4"
            >
              {item.url}
            </Link>
            <div className="flex min-w-0 flex-col gap-1 text-sm text-muted-foreground sm:max-w-1/2 sm:items-end sm:text-right">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    ({ analyzing: "info", queued: "secondary", done: "success", error: "error" } as const)[item.status]
                  }
                >
                  {item.status === "analyzing" && <Spinner />}
                  {queueItemStatus[item.status]}
                </Badge>
                {item.status === "error" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => queue.retry(item.id, undefined, requestTurnstileToken)}
                  >
                    Retry
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    queue.remove(item.id)
                    if (item.status === "analyzing" || item.status === "queued") toast.info("Analysis cancelled")
                  }}
                >
                  {item.status === "analyzing" || item.status === "queued" ? "Cancel" : "Remove"}
                </Button>
              </div>
              {item.status === "analyzing" && item.progress?.title ? <span>{item.progress.title}</span> : null}
              {item.status === "error" && item.message ? <span className="break-words">{item.message}</span> : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function AppPage() {
  return (
    <>
      <MediaForm />
      <AnalysisQueueSection />
      <ReportsSection />
    </>
  )
}

export const Route = createFileRoute("/app/")({
  head: () => ({
    meta: [
      { title: "App - MediaPeek" },
      {
        name: "description",
        content: "Analyze media files directly in your browser using Cloudflare Workers and MediaInfo.js.",
      },
    ],
  }),
  component: AppPage,
})
