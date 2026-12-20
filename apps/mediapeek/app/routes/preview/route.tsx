import { createFileRoute } from "@tanstack/react-router"

import { MediaView } from "~/components/media-view"
import { homeDemoFixture } from "~/lib/home-demo-fixture"

function PreviewPage() {
  const { sourceUrl, results } = homeDemoFixture
  const previewResults = {
    ...results,
    object: JSON.stringify(results.object, null, 2),
  }
  return (
    <main className="bg-background min-h-screen px-4 py-4 sm:px-8">
      <MediaView data={previewResults} url={sourceUrl} />
    </main>
  )
}

export const Route = createFileRoute("/preview")({
  head: () => ({
    meta: [
      { title: "Preview - MediaPeek" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PreviewPage,
})
