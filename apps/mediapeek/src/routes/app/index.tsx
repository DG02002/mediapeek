import { createFileRoute } from "@tanstack/react-router"

import { MediaForm } from "~/modules/analysis/media-form"
import { ReportsSection } from "~/modules/reports/reports-section"

function AppPage() {
  return (
    <>
      <MediaForm />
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
