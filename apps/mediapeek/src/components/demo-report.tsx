import { MediaView } from "~/components/media-view"
import { homeDemoFixture } from "~/lib/home-demo-fixture"

export default function DemoReport() {
  const { sourceUrl, results } = homeDemoFixture
  return <MediaView demo data={results} url={sourceUrl} />
}
