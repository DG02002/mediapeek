import type {JsonMediaInfo} from "../mediainfo-json"
export interface MediaInfo {
  options: {
    format?: 'object' | 'JSON' | 'XML' | 'HTML' | 'Text';
    coverData?: boolean;
    full?: boolean;
    chunkSize?: number;
  };
  analyzeData(
    getSize: () => number,
    readChunk: (size: number, offset: number) => Uint8Array | Promise<Uint8Array>,
  ): Promise<JsonMediaInfo>;
  inform(): string;
  reset(): void;
  close(): void;
}

export interface MediaInfoFactoryOptions {
  format: "object"
  instantiateWasm: (imports: WebAssembly.Imports, receive: (instance: WebAssembly.Instance) => void) => void
}

export declare function mediaInfoFactory(options: MediaInfoFactoryOptions): Promise<MediaInfo>
