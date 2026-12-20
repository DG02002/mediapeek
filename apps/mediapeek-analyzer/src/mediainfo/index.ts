import { mediaInfoFactory } from "./lib/mediainfo-bundle.js"
import type { JsonMediaInfo } from "./mediainfo-json"

type MediaInfoOptions = Awaited<ReturnType<typeof mediaInfoFactory>>["options"]
export interface MediaInfoInstance {
  options: MediaInfoOptions
  analyzeData: (
    size: () => number,
    readChunk: (size: number, offset: number) => Promise<Uint8Array>
  ) => Promise<JsonMediaInfo>
  inform: () => string
  close: () => void
}

export const createMediaInfo = async (): Promise<MediaInfoInstance> => {
  const { default: wasmModule } = await import("./lib/MediaInfoModule.wasm")
  const mediaInfo = await mediaInfoFactory({ format: "object", wasmModule })
  return {
    options: mediaInfo.options,
    analyzeData: (size, readChunk) => mediaInfo.analyzeData(size, readChunk),
    inform: () => mediaInfo.inform(),
    close: () => mediaInfo.close(),
  }
}
