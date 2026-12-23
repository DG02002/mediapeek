import type { MediaTrackMetadata } from "@mediapeek/shared/media"

import type { MediaStructureObject } from "~/lib/media-structure"

export type MediaTrackJSON = MediaStructureObject & MediaTrackMetadata & { "@type": string }
