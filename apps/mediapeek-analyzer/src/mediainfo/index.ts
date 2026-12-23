import { mediaInfoFactory } from "./lib/mediainfo-bundle.js"
import wasmModule from "./lib/MediaInfoModule.wasm"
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
  const mediaInfo = await mediaInfoFactory({
    format: "object",
    instantiateWasm(imports, receive) {
      receive(new WebAssembly.Instance(wasmModule, imports))
    },
  })
  return {
    options: mediaInfo.options,
    analyzeData: (size, readChunk) => mediaInfo.analyzeData(size, readChunk),
    inform: () => mediaInfo.inform(),
    close: () => mediaInfo.close(),
  }
}
