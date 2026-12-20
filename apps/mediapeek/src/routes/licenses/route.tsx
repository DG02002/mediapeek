import { createFileRoute } from "@tanstack/react-router"

import { policy } from "~/components/policy-layout"

export const Route = createFileRoute("/licenses")(
  policy(
    "Open-source licenses",
    "The MediaPeek source code and selected third-party attributions.",
    "The MediaPeek project license and selected third-party attributions.",
    [
      [
        "MediaPeek",
        "MediaPeek is released under the GNU General Public License, version 3.0. Read the [full project license](https://github.com/DG02002/mediapeek/blob/main/LICENSE).",
      ],
      [
        "Third-party acknowledgments",
        "MediaPeek uses the MediaInfo engine through [mediainfo.js](https://github.com/buzz/mediainfo.js), a WebAssembly port of MediaInfoLib. See [MediaInfo's license information](https://mediaarea.net/en/MediaInfo/License).",
        "The repository's [acknowledgments](https://github.com/DG02002/mediapeek/blob/main/README.md#acknowledgments) describe other named services and assets. This page is not a complete inventory of every third-party package; package-level license files and notices remain applicable.",
      ],
    ],
    false
  )
)
