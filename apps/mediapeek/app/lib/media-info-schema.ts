import { Schema } from "effect"

import type { MediaInfoJSON, MediaTrackJSON } from "~/types/media"

const isMediaInfoScalar = (value: Schema.Json) =>
  value === null || typeof value !== "object"
const isJsonObject = Schema.is(Schema.JsonObject)

const isMediaInfoTrack = (value: unknown): value is MediaTrackJSON => {
  if (!isJsonObject(value) || !Schema.is(Schema.String)(value["@type"])) {
    return false
  }

  return Object.entries(value).every(([key, property]) =>
    key === "extra" ? isJsonObject(property) : isMediaInfoScalar(property)
  )
}

export const MediaTrackJSONSchema =
  Schema.declare<MediaTrackJSON>(isMediaInfoTrack)

const isMediaInfoJSON = (value: unknown): value is MediaInfoJSON => {
  if (!isJsonObject(value)) {
    return false
  }

  if (value.media !== undefined) {
    if (!isJsonObject(value.media)) {
      return false
    }

    const tracks = value.media.track

    if (
      !Schema.is(Schema.Array(Schema.Json))(tracks) ||
      !tracks.every(isMediaInfoTrack)
    ) {
      return false
    }
  }

  if (value.creatingLibrary !== undefined) {
    if (
      !isJsonObject(value.creatingLibrary) ||
      !Schema.is(Schema.String)(value.creatingLibrary.name) ||
      !Schema.is(Schema.String)(value.creatingLibrary.version) ||
      !Schema.is(Schema.String)(value.creatingLibrary.url)
    ) {
      return false
    }
  }

  return true
}

export const MediaInfoJSONSchema =
  Schema.declare<MediaInfoJSON>(isMediaInfoJSON)
