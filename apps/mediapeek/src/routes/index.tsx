import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { createFileRoute, Link } from "@tanstack/react-router"
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react"
import type { ReactNode } from "react"

import { DemoArchive } from "~/components/demo-archive"
import { DemoMediaReads } from "~/components/demo-media-reads"
import DemoReport from "~/components/demo-report"
import { DemoSharing } from "~/components/demo-sharing"
import { DemoStack } from "~/components/demo-stack"
import { HomeASCII } from "~/components/home-ascii"
import { MediaIcon } from "~/components/media-view/media-icon"
import { TrademarkNotice } from "~/components/media-view/trademark-notice"
import { Icon } from "~/components/ui/icon"
import { copyright } from "~/lib/copyright"

const badgeGroups = [
  { title: "Picture", marks: ["sd", "hd", "4k", "3d", "hdr", "hdr10-plus", "dolby-vision", "av1"] },
  { title: "Cinema", marks: ["imax", "imax-enhanced", "immersive", "dolby"] },
  {
    title: "Audio",
    marks: [
      "aac",
      "dolby-audio",
      "dolby-atmos",
      "dts",
      "dts-x",
      "dts-hd-ma",
      "lossless",
      "hi-res-lossless",
      "apple-digital-master",
      "spatial",
    ],
  },
  { title: "Accessibility", marks: ["ad", "cc", "sdh"] },
]
const formatBadges = badgeGroups.flatMap((group) => group.marks)
const METADATA_ENGINE = {
  mediainfoJs: { version: "0.3.9", url: "https://mediainfo.js.org/" },
  mediaInfoLib: { version: "26.10", url: "https://github.com/MediaArea/MediaInfoLib" },
} as const

const GradientASCII = lazy(() => import("~/components/gradient-ascii/GradientASCII"))
const colors = ["#1e3fd8", "#f6f8ff", "#a5d8ff", "#38bdf8"]

const horizonMask = { glsl: "float mask(vec2 point) { return clamp((1.0 - point.y / uSize.y) * 4.0, 0.0, 1.0); }" }

const DemoComparison = lazy(() => import("~/components/demo-comparison"))

function CompareSection() {
  const section = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!section.current || typeof IntersectionObserver === "undefined") {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: "640px" }
    )
    observer.observe(section.current)
    return () => observer.disconnect()
  }, [])
  return (
    <section ref={section} aria-labelledby="comparison-heading" className="px-3 sm:px-10">
      <div className="mx-auto mb-10 max-w-7xl px-2 sm:mb-16">
        <div className="quiet-background w-fit">
          <h2 id="comparison-heading" className="text-4xl font-medium tracking-tighter sm:text-6xl lg:text-7xl">
            Compare two encodes.
          </h2>
          <p className="text-muted-foreground mt-4 max-w-xl text-lg text-pretty">
            Try the sample files below. Switch between text and JSON to see what changed, line by line.
          </p>
        </div>
      </div>
      <div className="report-frame mx-auto max-w-screen-2xl rounded-3xl p-1.5 sm:p-2">
        <div className="bg-background min-h-282 rounded-2xl border p-4 sm:p-8 md:min-h-158">
          {visible && (
            <Suspense fallback={<p role="status">Loading comparison…</p>}>
              <DemoComparison />
            </Suspense>
          )}
        </div>
      </div>
    </section>
  )
}

function Question({
  title,
  initiallyOpen = false,
  children,
}: {
  title: string
  initiallyOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(initiallyOpen)
  const id = useId()
  return (
    <div className="faq-item" data-open={open}>
      <h3>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {title}
        </button>
      </h3>
      <div id={id} className="faq-answer" inert={!open}>
        <div className="overflow-hidden">
          <p className="text-muted-foreground max-w-2xl pb-6 leading-relaxed text-pretty">{children}</p>
        </div>
      </div>
    </div>
  )
}

function HomePage() {
  return (
    <div className="home-page relative isolate">
      <div aria-hidden="true" className="ascii-horizon">
        <Suspense fallback={null}>
          <GradientASCII
            colors={colors}
            shape="horizon"
            characters=" 01"
            cellSize={18}
            density={0.8}
            mouseInteraction={false}
            maxFps={30}
            maxDpr={1.5}
            mask={horizonMask}
          />
        </Suspense>
      </div>
      <main className="home-main relative isolate overflow-clip">
        <section className="flex flex-col items-center px-5 text-center">
          <img src="/badges/icon-light.webp" alt="" className="hidden size-20 sm:size-28 dark:block" />
          <img src="/badges/icon-dark.webp" alt="" className="size-20 sm:size-28 dark:hidden" />
          <h1 className="hero-title mt-5 text-6xl font-medium tracking-tighter in-[.light]:text-white sm:text-8xl">
            MediaPeek
          </h1>
          <p className="hero-text mt-5 max-w-lg text-lg font-medium leading-snug text-balance in-[.light]:text-white sm:text-xl">
            Inspect video, audio and subtitle tracks from a public URL without downloading the whole file.
          </p>
          <Link
            to="/app"
            className="bg-foreground text-background mt-8 inline-flex h-12 items-center gap-2 rounded-full px-7 font-medium shadow-md hover:opacity-85 motion-safe:transition motion-safe:duration-150 active:scale-97"
          >
            Open App <Icon icon={ArrowRight02Icon} className="-me-1 size-7" />
          </Link>
        </section>
        <div className="relative">
          <HomeASCII />
          <section aria-label="MediaPeek Preview" className="page-width">
            <DemoReport />
          </section>
          <DemoStack />
          <DemoMediaReads />
          <DemoArchive />
          <CompareSection />
          <DemoSharing />
          <section aria-labelledby="format-title" className="mx-auto max-w-6xl px-5 sm:px-10">
            <div className="quiet-background">
              <h2
                id="format-title"
                className="text-center text-4xl font-medium tracking-tighter text-balance sm:text-6xl"
              >
                Format badges.
              </h2>
              <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-center text-lg text-balance">
                Look for these marks in a report to spot video formats, audio features and accessibility options.
              </p>
              <div className="format-gallery">
                {badgeGroups.map(({ title, marks }) => (
                  <div key={title} className="format-row">
                    <h3 className="text-muted-foreground text-sm font-medium">{title}</h3>
                    <ul>
                      {marks.map((name) => (
                        <li key={name}>
                          <MediaIcon name={name} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="grid gap-6 lg:grid-cols-3 lg:gap-12">
                <p className="text-muted-foreground text-sm leading-relaxed">
                  Third-party marks belong to their respective owners. MediaPeek uses them for identification only.
                  Video and audio badge assets come from Apple TV and Apple Music.
                </p>
                <div className="lg:col-span-2 [&>div]:mt-0">
                  <TrademarkNotice badges={formatBadges} />
                </div>
              </div>
            </div>
          </section>
        </div>
        <section aria-labelledby="faq-heading" className="home-faq mx-auto max-w-6xl px-5 sm:px-10">
          <h2 id="faq-heading" className="text-4xl font-medium tracking-tighter sm:text-6xl">
            FAQ
          </h2>
          <div className="faq-list">
            <Question title="Which links can I use?" initiallyOpen>
              Paste an HTTP or HTTPS link that points straight to a file. Public Google Drive files work too. Links that
              need a sign-in won’t work.
            </Question>
            <Question title="Does it download the whole file?">
              No. MediaPeek asks the server for small pieces of the file, never more than 12 MiB per read. If the server
              can’t send pieces, MediaPeek reads the first 4 MiB and stops, so some details may be missing.
            </Question>
            <Question title="Can I open a file from my computer?">
              No, it only reads links. For files on your own computer, use the{" "}
              <a href="https://mediaarea.net/en/MediaInfo" className="text-foreground underline underline-offset-4">
                MediaInfo app
              </a>
              . It comes from the team behind the library MediaPeek uses.
            </Question>
            <Question title="Can it look inside an archive?">
              Yes. Paste a public ZIP or TAR link and you get a report on the first file inside. The archive name
              appears above the filename in the report.
            </Question>
            <Question title="Where are my reports saved?">
              In this browser, with no account. You can copy a report as JSON or text, or download it as a PNG. A report
              leaves your browser only when you choose Share, which uploads an encrypted copy to PrivateBin. Clearing
              site data deletes your reports.
            </Question>
            <Question title="Why can’t I see Download PNG?">
              Your browser is out of date. Download PNG needs Chrome or Edge 152, Firefox 155, Safari 27 or newer, so
              the image looks the same as your report. Update your browser and it appears in the report’s menu. On an
              iPhone or iPad, update iOS or iPadOS.
            </Question>
            <Question title="Can I compare two files?">
              Yes. Analyze both files. In Recent, open the menu for the first file, choose Compare and select the second
              file. If a format isn’t saved yet, MediaPeek reads the link again to get it.
            </Question>
            <Question title="What reads the metadata?">
              MediaPeek uses{" "}
              <a href={METADATA_ENGINE.mediainfoJs.url} className="text-foreground underline underline-offset-4">
                mediainfo.js v{METADATA_ENGINE.mediainfoJs.version}
              </a>{" "}
              to run{" "}
              <a href={METADATA_ENGINE.mediaInfoLib.url} className="text-foreground underline underline-offset-4">
                MediaInfoLib v{METADATA_ENGINE.mediaInfoLib.version}
              </a>{" "}
              in WebAssembly.
              <small className="mt-2 block">MediaInfo library © 2002–2026 MediaArea.net SARL.</small>
            </Question>
          </div>
          <p className="faq-more">
            Something else?{" "}
            <a
              href="https://github.com/DG02002/mediapeek/issues"
              className="text-foreground underline underline-offset-4"
            >
              Ask on GitHub
            </a>
          </p>
        </section>
      </main>
      <footer className="home-footer overflow-hidden px-5 sm:px-10">
        <div className="flex flex-wrap items-center justify-between gap-5 text-sm">
          <span className="flex items-center gap-3 max-sm:order-last">
            <img src="/badges/icon-light.webp" alt="" className="hidden size-6 dark:block" />
            <img src="/badges/icon-dark.webp" alt="" className="size-6 dark:hidden" />
            {copyright}
          </span>
          <div className="flex items-center justify-between gap-6 max-sm:grow">
            <Link className="hover:underline underline-offset-4" to="/privacy">
              Privacy &amp; Terms
            </Link>
            <a className="flex items-center gap-2" href="https://github.com/DG02002/mediapeek">
              <img
                src="/brand/github/GitHub_Lockup_Black_Clearspace.svg"
                alt="GitHub"
                className="h-8 w-auto dark:hidden"
              />
              <img
                src="/brand/github/GitHub_Lockup_White_Clearspace.svg"
                alt="GitHub"
                className="hidden h-8 w-auto dark:block"
              />
              <span className="underline underline-offset-4">DG02002</span>
            </a>
          </div>
        </div>
        <div className="home-wordmark" aria-hidden="true">
          MediaPeek
        </div>
      </footer>
    </div>
  )
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "MediaPeek - View MediaInfo online from a URL" },
      {
        name: "description",
        content:
          "View MediaInfo details for a public media URL. Inspect video, audio and subtitle tracks without downloading the whole file. No account needed.",
      },
    ],
  }),
  component: HomePage,
})
