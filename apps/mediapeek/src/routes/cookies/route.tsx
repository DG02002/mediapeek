import { createFileRoute, Link } from "@tanstack/react-router"

import { PolicyLayout, PolicySection } from "~/components/policy-layout"

function CookiePolicy() {
  return (
    <PolicyLayout
      title="Cookie Policy"
      description="How MediaPeek uses browser storage and optional verification."
    >
      <PolicySection title="What MediaPeek stores">
        <p>
          MediaPeek stores your display preference under <code>theme</code> in
          local storage. If your browser blocks storage, your choice lasts until
          you reload the page.
        </p>
        <p>
          Saved Media Reports stay in IndexedDB on this device. The app does not
          set cookies for your theme or verification.
        </p>
      </PolicySection>

      <PolicySection title="Turnstile and provider-managed storage">
        <p>
          Turnstile is a separate, optional feature and is disabled by default.
          When it is enabled, the browser loads Cloudflare&apos;s Turnstile
          script and sends its response token to Cloudflare for verification.
          MediaPeek&apos;s code does not identify Cloudflare-managed cookies for
          the production hostname. Cloudflare&apos;s cookie documentation
          describes cookies used by its products, but the repository does not
          identify which edge products are enabled for the deployed hostname.
          Check that configuration before publication. See the{" "}
          <a
            href="https://developers.cloudflare.com/fundamentals/reference/policies-compliances/cloudflare-cookies/"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            Cloudflare cookie documentation
          </a>
          , Cloudflare&apos;s{" "}
          <a
            href="https://www.cloudflare.com/turnstile-privacy-policy/"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            Turnstile Privacy Addendum
          </a>{" "}
          and{" "}
          <a
            href="https://www.cloudflare.com/policies/privacy/"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            Privacy Policy
          </a>
          . Provider-managed cookie names and durations may depend on the
          deployed configuration and need review before this draft is published.
        </p>
      </PolicySection>

      <PolicySection title="Browser controls and other storage">
        <p>
          You can manage cookies and storage in your browser. Clearing site data
          removes saved reports and resets your theme. Read the{" "}
          <Link to="/privacy" className="underline underline-offset-4">
            Privacy Policy
          </Link>{" "}
          for details on saving and sharing reports.
        </p>
      </PolicySection>

      <PolicySection title="Review before publication">
        <p>
          Confirm the Cloudflare products and other services enabled for the
          production hostname, then verify any provider-managed cookie names,
          purposes, durations, and domains against that configuration.
        </p>
      </PolicySection>

      <PolicySection title="Related policies">
        <p>
          The{" "}
          <Link to="/privacy" className="underline underline-offset-4">
            Privacy Policy
          </Link>
          ,{" "}
          <Link to="/terms" className="underline underline-offset-4">
            Terms of Use
          </Link>
          , and{" "}
          <Link to="/usage" className="underline underline-offset-4">
            Usage Policy
          </Link>{" "}
          are part of this policy set. Product and legal review is required
          before publication.
        </p>
      </PolicySection>
    </PolicyLayout>
  )
}

export const Route = createFileRoute("/cookies")({
  head: () => ({
    meta: [
      { title: "Cookie Policy - MediaPeek" },
      {
        name: "description",
        content: "Cookies and browser storage used by the MediaPeek web app.",
      },
    ],
  }),
  component: CookiePolicy,
})
