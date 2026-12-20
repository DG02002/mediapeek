import { createFileRoute, Link } from "@tanstack/react-router"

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
  const { snapshot } = useAnalysisQueue()

  if (snapshot.items.length === 0) {
    return null
  }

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
            <div className="flex shrink-0 flex-col text-sm text-muted-foreground sm:items-end">
              <span>{queueItemStatus[item.status]}</span>
              {item.status === "analyzing" && item.progress?.title ? (
                <span>{item.progress.title}</span>
              ) : null}
              {item.status === "error" && item.message ? (
                <span>{item.message}</span>
              ) : null}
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
        content:
          "Analyze media files directly in your browser using Cloudflare Workers and MediaInfo.js.",
      },
    ],
  }),
  component: AppPage,
})
