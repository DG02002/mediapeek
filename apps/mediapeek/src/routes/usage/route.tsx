import { createFileRoute } from "@tanstack/react-router"

import { policy } from "~/components/policy-layout"

export const Route = createFileRoute("/usage")(
  policy(
    "Usage Policy",
    "This draft covers the public media analysis service and the responsibilities that come with submitting URLs.",
    "Rules for submitting media URLs to MediaPeek.",
    [
      [
        "Purpose and scope",
        "MediaPeek analyzes technical metadata from media URLs you submit. This Usage Policy applies to the public analysis service and should be read with the [Terms of Use](/terms) and [Privacy Policy](/privacy).",
        "MediaPeek has no accounts or sign-in. You are responsible for the URLs you submit and for deciding whether to export or share the resulting metadata.",
      ],
      [
        "Use URLs you are authorized to access",
        "Submit only URLs you are authorized to access and analyze. Do not use MediaPeek to bypass authentication or a source host's access controls, or to request private or internal network resources.",
        "MediaPeek applies outbound target checks and blocks local and private network destinations. The source host can refuse requests or return incomplete data. See the [Privacy Policy](/privacy) for information about the requests made to the source host.",
      ],
      [
        "Protect the service",
        "Do not interfere with MediaPeek, evade its request limits, or probe its security. The analyze endpoint applies admission control and may reject requests that exceed its configured limit. Turnstile is a separate feature that is disabled by default.",
        "Do not use MediaPeek to access systems or data without authorization, disrupt a source host, or violate the rights of other people. The examples in this section are illustrative and do not change the service limits described in the [Terms of Use](/terms).",
      ],
      [
        "History and sharing",
        "Your history stays in your browser until you delete it or clear the site's browser data. If you create a share link, the selected output is encrypted in your browser and uploaded to PrivateBin. Anyone with the complete link can read the shared metadata. Share only metadata you are authorized to disclose.",
      ],
      [
        "Reporting and policy status",
        "For service questions, use the [MediaPeek GitHub issues page](https://github.com/DG02002/mediapeek/issues). Issues are public; do not include private URLs, credentials, or personal information. Report suspected security vulnerabilities using the [private vulnerability reporting form](https://github.com/DG02002/mediapeek/security/advisories/new).",
        "MediaPeek does not provide an account-based appeal flow. This draft does not describe additional monitoring, suspension, or enforcement processes. Product and legal review is required before publication.",
      ],
      [
        "Related policies",
        "Read the [Terms of Use](/terms), [Privacy Policy](/privacy), and [Cookie Policy](/cookies). All require product and legal review before publication.",
      ],
      [
        "Review before publication",
        "Confirm the service operator and private contact for service or security reports. Add enforcement actions or a review process only if the product owner and legal reviewer approve them.",
      ],
    ]
  )
)
