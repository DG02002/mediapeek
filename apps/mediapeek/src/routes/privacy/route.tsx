import { createFileRoute } from "@tanstack/react-router"

import { policy } from "~/components/policy-layout"

export const Route = createFileRoute("/privacy")(
  policy(
    "Privacy Policy",
    "This draft describes the information processed when you analyze a media URL, keep metadata in your browser, export it, or choose to share it.",
    "How the MediaPeek web app handles URLs, metadata, and sharing.",
    [
      [
        "How MediaPeek works",
        "MediaPeek has no accounts or sign-in. When you submit a URL, your browser sends it to MediaPeek's analyze endpoint. The web Worker validates the request and passes it to the analyzer Worker, which requests media bytes from the source URL and returns the analysis.",
        "The analyzer uses byte-range requests where the source supports them. The source host receives those requests from MediaPeek's infrastructure and may process them under its own privacy terms. A URL can contain private or identifying information, so submit only URLs you intend to send to the service and their source host.",
      ],
      [
        "Your history stays in your browser",
        "Analysis results remain in the browser unless you choose to export or share them. MediaPeek automatically stores the source URL and either the requested outputs or the failure message in IndexedDB on your device. If you reopen an unfinished analysis within five minutes, MediaPeek may resend the URL once to restart it. Each entry remains there until you delete it or clear this site's browser data. MediaPeek does not keep server-side copies of your history.",
        "Exporting downloads the selected metadata to your device.",
      ],
      [
        "Clipboard and browser storage",
        "When your browser allows clipboard access, MediaPeek can check for a URL when you focus the media URL field. The clipboard value stays in your browser unless you submit it for analysis. You can also paste a URL directly into the field.",
        "MediaPeek saves your display preference in local storage. Turnstile is disabled by default. If enabled, your browser loads Cloudflare Turnstile and MediaPeek sends the response token to Cloudflare for server-side verification. See Cloudflare's [Turnstile Privacy Addendum](https://www.cloudflare.com/turnstile-privacy-policy/).",
      ],
      [
        "Sharing metadata",
        "Sharing is optional. When you choose Share, MediaPeek encrypts the selected output in your browser and uploads the encrypted payload to the configured host, `privatebin.net`. The generated link contains the decryption key in its URL fragment. Anyone with the full link can view the shared metadata, so share it only with people you trust. MediaPeek saves the full link, including its key, with your local history so you can reuse it. Clearing history removes the local copy but does not delete the upload. The upload is configured to expire after one week; the host controls the stored paste and its availability.",
        "Read the [PrivateBin host](https://privatebin.net/) and [PrivateBin project information](https://privatebin.info/) for information about the software. The repository does not include the hosting operator's privacy or retention terms; confirm those before publication.",
      ],
      [
        "Service diagnostics",
        "The web Worker uses your IP address to limit analysis requests. Its request log records the request ID, method, route category, status, elapsed time and service version. It omits the submitted media URL and metadata.",
        "MediaPeek runs on Cloudflare Workers. Cloudflare processes traffic to deliver the service and may handle information under its own terms. See the [Cloudflare Privacy Policy](https://www.cloudflare.com/policies/privacy/). The repository does not establish a retention period for infrastructure or diagnostic logs.",
      ],
      [
        "Your choices and questions",
        "You can clear your history in MediaPeek or clear this site's browser data, including its cookies. You control whether to export metadata or create a PrivateBin share link.",
        "For questions or corrections, use the [MediaPeek GitHub issues page](https://github.com/DG02002/mediapeek/issues). Issues are public; do not include personal, private, or confidential information.",
        "The repository does not designate a private channel for privacy requests or name the service operator responsible for them. Confirm both before publication; public GitHub issues are not a private request channel.",
      ],
      [
        "Related policies",
        "Read the [Terms of Use](/terms), [Cookie Policy](/cookies), and [Usage Policy](/usage) with this draft. These policies need product and legal review before publication.",
      ],
      [
        "Review before publication",
        "Confirm the service operator, privacy contact, deployment and logging configuration, log retention period, and any production services that process visitor information. Review the privacy and retention terms for the configured PrivateBin host as well. The repository does not provide those details.",
      ],
    ]
  )
)
