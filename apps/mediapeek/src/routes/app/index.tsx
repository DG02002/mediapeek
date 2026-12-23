import { createFileRoute, useLocation } from "@tanstack/react-router"
import { useEffect } from "react"

import { MediaForm } from "~/modules/analysis/media-form"
import { ReportsSection } from "~/modules/reports/reports-section"
import { useStoredReports } from "~/modules/reports/use-stored-reports"

function AppPage() {
  const history = useStoredReports({ recover: true })
  const hash = useLocation({ select: (location) => location.hash })
  useEffect(() => {
    if (hash === "media-url") document.getElementById("media-url")?.focus()
  }, [hash])
  return (
    <>
      <MediaForm history={history} />
      <ReportsSection reportsSnapshot={history} />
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
