import { createFileRoute } from "@tanstack/react-router"

import DemoReport from "~/components/demo-report"

function PreviewPage() {
  return (
    <main className="bg-background min-h-screen px-4 py-4 sm:px-8">
      <DemoReport />
    </main>
  )
}

export const Route = createFileRoute("/preview")({
  head: () => ({ meta: [{ title: "Preview - MediaPeek" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: PreviewPage,
})
