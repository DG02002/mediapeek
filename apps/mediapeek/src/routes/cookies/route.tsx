import { createFileRoute } from "@tanstack/react-router"

import { policy } from "~/components/policy-layout"

export const Route = createFileRoute("/cookies")(
  policy(
    "Cookie Policy",
    "How MediaPeek uses browser storage and optional verification.",
    "Cookies and browser storage used by the MediaPeek web app.",
    [
      [
        "What MediaPeek stores",
        "MediaPeek stores your theme and default MediaInfo view under `theme` and `mediaView` in local storage. If your browser blocks storage, your choices last until you reload the page.",
        "Your history stays in IndexedDB on this device. The app does not set cookies for your theme or verification.",
      ],
      [
        "Turnstile and provider-managed storage",
        "Turnstile is a separate, optional feature and is disabled by default. When it is enabled, the browser loads Cloudflare's Turnstile script and sends its response token to Cloudflare for verification. MediaPeek's code does not identify Cloudflare-managed cookies for the production hostname. Cloudflare's cookie documentation describes cookies used by its products, but the repository does not identify which edge products are enabled for the deployed hostname. Check that configuration before publication. See the [Cloudflare cookie documentation](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/cloudflare-cookies/), Cloudflare's [Turnstile Privacy Addendum](https://www.cloudflare.com/turnstile-privacy-policy/) and [Privacy Policy](https://www.cloudflare.com/policies/privacy/). Provider-managed cookie names and durations may depend on the deployed configuration and need review before this draft is published.",
      ],
      [
        "Browser controls and other storage",
        "You can manage cookies and storage in your browser. Clearing site data removes your history and resets your display preferences. Read the [Privacy Policy](/privacy) for details on saving and sharing metadata.",
      ],
      [
        "Review before publication",
        "Confirm the Cloudflare products and other services enabled for the production hostname, then verify any provider-managed cookie names, purposes, durations, and domains against that configuration.",
      ],
      [
        "Related policies",
        "The [Privacy Policy](/privacy), [Terms of Use](/terms), and [Usage Policy](/usage) are part of this policy set. Product and legal review is required before publication.",
      ],
    ]
  )
)
