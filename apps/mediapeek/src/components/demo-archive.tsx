import { FileZipIcon } from "@hugeicons/core-free-icons"
import { inspectArchiveEntry } from "@mediapeek/shared/archive"

import { Icon } from "~/components/ui/icon"

import { useReadSequence } from "./use-read-sequence"

// ZIP header from a DEFLATE ZIP of the sample FLAC recording.
const header = new Uint8Array(
  "504b03041400000008004d85965d3a2f8650565f00000099000009000000546964652e666c6163"
    .match(/../g)
    ?.map((byte) => Number.parseInt(byte, 16)) ?? []
)
const entry = inspectArchiveEntry(header)
const columns = 13
const delay = () => 3200
const fields = [
  { name: "File name", start: 30, end: 39, value: entry?.name },
  { name: "Compression", start: 8, end: 10, value: entry?.compression.toUpperCase() },
  { name: "Compressed size", start: 18, end: 22, value: entry?.compressedSize?.toLocaleString("en-US") + " bytes" },
  { name: "Original size", start: 22, end: 26, value: entry?.uncompressedSize?.toLocaleString("en-US") + " bytes" },
]
export function DemoArchive() {
  const { ref, step } = useReadSequence(fields.length - 1, delay)
  if (!entry) return null
  return (
    <section aria-labelledby="archive-title" className="archive-section px-5 sm:px-10">
      <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-2 lg:gap-20">
        <div className="quiet-background max-w-lg">
          <h2 id="archive-title" className="text-4xl font-medium tracking-tighter text-balance sm:text-6xl">
            Look inside an archive.
          </h2>
          <p className="text-muted-foreground mt-5 text-lg text-pretty">
            MediaPeek finds the first file inside a ZIP or TAR archive. This ZIP header reveals the recording’s name and
            size in just {entry.dataOffset} bytes.
          </p>
        </div>
        <figure className="zip-example" ref={ref}>
          <figcaption className="flex items-center justify-between gap-2 font-medium">
            <span className="flex items-center gap-2">
              <Icon icon={FileZipIcon} className="size-5" />
              Sounds.zip
            </span>
            <span className="text-muted-foreground text-sm">ZIP header</span>
          </figcaption>
          <div className="zip-bytes" aria-hidden="true" style={{ "--columns": columns }}>
            {Array.from(header, (byte, i) => (
              <span key={i} data-active={i >= fields[step].start && i < fields[step].end}>
                {byte.toString(16).padStart(2, "0")}
              </span>
            ))}
            {fields.map(({ start, end, name }, i) => (
              <div
                key={name}
                className="zip-selection"
                data-active={i === step}
                style={{
                  "--row": Math.floor(start / columns) + 1,
                  "--column": (start % columns) + 1,
                  "--count": end - start,
                }}
              />
            ))}
          </div>
          <dl>
            {fields.map(({ name, value }, i) => (
              <div key={name} data-active={step === i}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </figure>
      </div>
    </section>
  )
}
