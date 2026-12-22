import { createFileRoute } from "@tanstack/react-router"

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
    <div className="flex min-h-screen flex-col">
      <Header brandOnly />
      <main className="page-width flex-1 py-6 sm:py-10">
        <article className="space-y-6 text-base leading-7 [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mb-1 [&_h2]:text-lg [&_h2]:font-medium">
          <header className="space-y-2">
            <h1 className="text-3xl font-medium tracking-tight">Privacy &amp; Terms</h1>
            <p>MediaPeek analyzes public media URLs without an account. Your report history stays in this browser.</p>
          </header>
          <section>
            <h2>What happens to your URL</h2>
            <p>
              MediaPeek sends the URL to its analyzer on Cloudflare, which requests parts of the file from the source.
              Avoid links containing passwords or private tokens. Retrying, reopening an unfinished analysis or
              requesting missing details can send the URL again.
            </p>
          </section>
          <section>
            <h2>Browser storage and cookies</h2>
            <p>
              With permission, MediaPeek checks your clipboard for a URL. It stays local until you submit it. Your
              browser saves URLs, reports, errors and share links. Use <strong>Settings → Clear history</strong> to
              remove them. Clearing site data also resets your preferences, which use local storage instead of cookies.
            </p>
          </section>
          <section>
            <h2>Exporting and sharing</h2>
            <p>
              Exports stay on your device. Share encrypts the selected output in your browser and uploads it to{" "}
              <a href="https://privatebin.net/">PrivateBin</a> with a one-week expiry. Anyone with the full link can
              read it. Clearing history removes your saved link but leaves the upload in place.
            </p>
          </section>
          <section>
            <h2>Service protection</h2>
            <p>
              MediaPeek uses your IP address to limit requests and logs request status and timing for diagnostics.{" "}
              <a href="https://www.cloudflare.com/policies/privacy/">Cloudflare</a> processes traffic and may check your
              browser with <a href="https://www.cloudflare.com/turnstile-privacy-policy/">Turnstile</a> when
              verification is enabled.
            </p>
          </section>
          <section>
            <h2>Terms of use</h2>
            <p>
              Only analyze media you have permission to access and share only metadata you may disclose. Don’t bypass
              access controls, request limits or network restrictions. Results can be incomplete or inaccurate.
            </p>
          </section>
          <p className="text-muted-foreground text-sm leading-6">
            Ask questions on <a href="https://github.com/DG02002/mediapeek/issues">GitHub</a>. Issues are public, so
            leave out private information.{" "}
            <a href="https://github.com/DG02002/mediapeek/security/advisories/new">Report security issues privately</a>.
            See the <a href="https://github.com/DG02002/mediapeek/blob/main/LICENSE">project license</a>.
          </p>
        </article>
      </main>
      <Footer copyrightOnly />
    </div>
  )
}
