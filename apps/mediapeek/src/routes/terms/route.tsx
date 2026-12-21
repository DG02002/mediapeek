import { createFileRoute } from "@tanstack/react-router"

import { policy } from "~/components/policy-layout"

export const Route = createFileRoute("/terms")(
  policy(
    "Terms of Use",
    "This draft describes the MediaPeek web app, its public analysis service, and expected use.",
    "Draft terms describing the MediaPeek web app and analysis service.",
    [
      [
        "About this draft",
        "MediaPeek analyzes technical metadata from a public media URL you submit. The repository does not identify the service's legal operator or contracting entity, or establish when visitors accept these terms. Confirm those details before using this page as an agreement.",
      ],
      [
        "Service and availability",
        "The web app validates a submitted URL and asks the analyzer Worker to inspect the remote media. The analyzer reads byte ranges where the source supports them and returns the metadata produced by MediaInfo. Source hosts can refuse requests, and unsupported formats or service limits can prevent an analysis from completing.",
        "Analysis results can be incomplete or incorrect. Review the results before relying on them.",
      ],
      [
        "Your responsibilities",
        "Submit only URLs you are authorized to access and analyze. Do not use MediaPeek to bypass authentication or a source host's access controls, request private or internal network resources, interfere with the service, evade its request limits, or probe its security.",
        "You are responsible for the URLs you submit and for deciding whether to export or share the resulting metadata. Submitting a URL does not transfer ownership of the media or its metadata.",
      ],
      [
        "Metadata and third-party services",
        "Your history stays in your browser until you delete it or clear the site's browser data. Exporting downloads the selected metadata to your device. If you choose to share metadata, MediaPeek encrypts the selected output in your browser and uploads it to PrivateBin. The link contains the decryption key in its URL fragment; anyone with the complete link can read the shared metadata.",
        "MediaPeek runs on Cloudflare Workers. Media requests go from the analyzer to the media source host. Cloudflare and PrivateBin operate separate services and may process requests under their own terms and privacy practices.",
      ],
      [
        "Project license",
        "The MediaPeek source code is available under the GNU General Public License, version 3.0. Read the [project license](https://github.com/DG02002/mediapeek/blob/main/LICENSE). These draft terms do not replace that license.",
      ],
      [
        "Questions and related policies",
        "For questions or corrections, use the [MediaPeek GitHub issues page](https://github.com/DG02002/mediapeek/issues). Issues are public; do not include personal, private, or confidential information.",
        "Read the [Privacy Policy](/privacy), [Cookie Policy](/cookies), and [Usage Policy](/usage).",
      ],
      [
        "Terms requiring approval before publication",
        "The repository does not establish the legal operator and address, method of acceptance, governing law or dispute venue, effective date, warranty or liability terms, indemnity obligations, or rights to use feedback. Product and qualified legal reviewers must supply and approve those terms before publication.",
      ],
    ]
  )
)
