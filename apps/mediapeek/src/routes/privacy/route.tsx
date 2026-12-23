import { createFileRoute } from "@tanstack/react-router"

import { cloudflareMark, gitHubMark } from "~/components/brand-marks"
import { Footer } from "~/components/footer"
import { Header } from "~/components/header"

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy & Terms - MediaPeek" },
      {
        name: "description",
        content:
          "How MediaPeek analyzes public URLs, saves reports in your browser and shares metadata when you choose.",
      },
    ],
  }),
  component: PrivacyAndTerms,
})

function PrivacyAndTerms() {
  return (
    <div className="privacy-page flex min-h-screen flex-col">
      <Header brandOnly />
      <main className="page-width flex-1 pt-8 pb-10 sm:pt-10 sm:pb-16">
        <article className="mx-auto max-w-2xl space-y-10 text-base leading-7 text-pretty sm:space-y-12 [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 [&_h2]:text-xl [&_h2]:font-medium [&_h2]:tracking-tight sm:[&_h2]:text-2xl [&_p]:text-foreground/75 [&_section]:space-y-3 [&_strong]:text-foreground [&_strong]:font-medium">
          <header className="space-y-4">
            <h1 className="text-4xl font-medium tracking-tighter sm:text-5xl">Privacy &amp; Terms</h1>
            <p className="text-lg">You don’t need an account. Your report history stays in this browser.</p>
          </header>
          <section>
            <h2>Your link</h2>
            <p>
              We send your link to our analyzer on Cloudflare. It asks the file’s server for parts of the file. Don’t
              use links that contain passwords or private tokens.
            </p>
            <p>
              We may send the link again when you retry, reopen an unfinished analysis or open a format that isn’t saved
              yet.
            </p>
            <p>We log the full link you enter to help us improve MediaPeek.</p>
            <p>
              These logs stay on Cloudflare for up to 7 days. They can also include your IP address and browser details.
              Clearing your history doesn’t remove them.
            </p>
          </section>
          <section>
            <h2>What your browser saves</h2>
            <p>
              Your browser saves your links, reports, errors and share links. To remove them, go to{" "}
              <strong>Settings → Clear history</strong>.
            </p>
            <p>Your preferences are kept in local storage, not in cookies. Clearing your site data resets them too.</p>
            <p>
              If you allow it, MediaPeek checks your clipboard for a link. That link stays in your browser until you
              submit it.
            </p>
          </section>
          <section>
            <h2>Downloading and sharing</h2>
            <p>PNG images you download stay on your device.</p>
            <p>
              When you share a report, your browser encrypts it and uploads it to{" "}
              <a className="whitespace-nowrap decoration-privatebin" href="https://privatebin.net/">
                <img src="/badges/privatebin.svg" alt="" className="me-1 inline-block size-4 align-text-bottom" />
                PrivateBin
              </a>
              . It expires after one week. Anyone with the full link can read it.
            </p>
            <p>Clearing your history removes your saved link, but not the upload.</p>
          </section>
          <section>
            <h2>Keeping MediaPeek running</h2>
            <p>
              We use your IP address to limit requests. We also log the status and timing of requests so we can find
              problems.
            </p>
            <p>
              <a
                className="whitespace-nowrap decoration-cloudflare"
                href="https://www.cloudflare.com/policies/privacy/"
              >
                <svg viewBox="0 6.5 24 11" aria-hidden="true" className="me-1 inline-block h-3 w-auto align-baseline">
                  {cloudflareMark}
                </svg>
                Cloudflare
              </a>{" "}
              handles our traffic. When verification is on, its{" "}
              <a className="decoration-cloudflare" href="https://www.cloudflare.com/turnstile-privacy-policy/">
                Turnstile
              </a>{" "}
              tool may check your browser.
            </p>
          </section>
          <section>
            <h2>Terms of use</h2>
            <p>Only analyze files you have permission to access. Only share details you’re allowed to share.</p>
            <p>Don’t try to get around access controls, request limits or network restrictions.</p>
            <p>Results can be incomplete or wrong.</p>
          </section>
          <section>
            <h2>Questions</h2>
            <p>
              Ask on{" "}
              <a className="whitespace-nowrap" href="https://github.com/DG02002/mediapeek/issues">
                <svg viewBox="0 0 1024 1024" aria-hidden="true" className="me-1 inline-block size-4 align-text-bottom">
                  {gitHubMark}
                </svg>
                GitHub
              </a>
              . Issues are public, so leave out private information.
            </p>
            <p>
              Found a security problem?{" "}
              <a href="https://github.com/DG02002/mediapeek/security/advisories/new">Report it privately</a>. You can
              also read the <a href="https://github.com/DG02002/mediapeek/blob/main/LICENSE">project license</a>.
            </p>
            <p>
              MediaPeek uses the MediaInfo library under its{" "}
              <a href="https://mediaarea.net/en/MediaInfo/License">BSD-style license</a>. See the{" "}
              <a href="https://github.com/DG02002/mediapeek#acknowledgments">acknowledgments</a> for other projects.
            </p>
          </section>
        </article>
      </main>
      <Footer copyrightOnly />
    </div>
  )
}
