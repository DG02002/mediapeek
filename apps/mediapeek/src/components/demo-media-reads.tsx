import trace from "./mp4-reads.json"
import { useReadSequence } from "./use-read-sequence"

const { reads, fileSize } = trace
const last = reads.length - 1
const delay = (step: number) => (step === last ? 4500 : step < 2 ? 2400 : 125)
const results = [
  ["Container", "MPEG-4", "M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10"],
  ["Video", "AVC", "M2 4h20v16H2z M7 4v16 M17 4v16 M2 9h5 M17 9h5 M2 15h5 M17 15h5"],
  ["Audio", "AAC", "M2 10v4 M7 5v14 M12 2v20 M17 6v12 M22 10v4"],
]
const blockSize = reads[0].length
const columns = 28
const blocks = Array.from({ length: Math.ceil(fileSize / blockSize) }, (_, index) => {
  const start = index * blockSize
  const first = reads.findIndex((read) => read.start < start + blockSize && read.start + read.length > start)
  return { index, first, x: (index % columns) * 10 + 1, y: Math.floor(index / columns) * 7.8 + 1 }
})

const unreadBlocks = blocks
  .filter((block) => block.first < 0)
  .map(({ index, x, y }) => <rect key={index} x={x} y={y} width="7.5" height="5.5" rx="1.3" />)
const sampledBlocks = blocks.filter((block) => block.first >= 0)

function FileMap({ step, stage }: { step: number; stage: number }) {
  const current = Math.floor(reads[step].start / blockSize)
  return (
    <div className="read-bytes">
      <div className="flex items-center justify-between font-medium">
        MP4 <span className="text-muted-foreground text-sm">{Math.round(fileSize / 1024 ** 2)} MiB</span>
      </div>
      <svg viewBox="0 0 280 156" className="file-map" aria-hidden="true">
        {unreadBlocks}
        {sampledBlocks.map(({ index, first, x, y }) => (
          <rect
            key={index}
            x={x}
            y={y}
            width="7.5"
            height="5.5"
            rx="1.3"
            data-read={first <= step}
            data-current={index === current}
          />
        ))}
      </svg>
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">
          Read {step + 1} of {reads.length}
        </span>
        <span className="font-medium">{["File header", "Track index", "Media samples", "Complete"][stage]}</span>
      </div>
    </div>
  )
}
function Connections({ output = false }: { output?: boolean }) {
  return (
    <svg aria-hidden="true" className="read-lines" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">
      {(output ? [-1, 0, 1] : [-3, -2, -1, 0, 1, 2, 3]).map((i) => {
        const start = 50 + i * (output ? 6 : 5)
        const end = 50 + i * (output ? 35 : 10.5)
        return (
          <g key={i}>
            <path
              vectorEffect="non-scaling-stroke"
              d={
                output
                  ? `M0 ${start} C45 ${start} 55 ${end} 100 ${end}`
                  : `M0 ${end} C45 ${end} 55 ${start} 100 ${start}`
              }
            />
            <path className="read-contact" vectorEffect="non-scaling-stroke" d={`M${output ? 0 : 100} ${start}h0`} />
          </g>
        )
      })}
    </svg>
  )
}
export function DemoMediaReads() {
  const { ref, step, running } = useReadSequence(last, delay)
  const stage = step === last ? 3 : Math.min(step, 2)
  return (
    <section aria-labelledby="reads-title" className="px-5 sm:px-10">
      <div className="mx-auto max-w-268">
        <div className="quiet-background mx-auto max-w-3xl">
          <h2 id="reads-title" className="text-center text-4xl font-medium tracking-tighter text-balance sm:text-6xl">
            How MediaInfo reads a file.
          </h2>
          <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-center text-lg text-balance">
            MediaInfo found both tracks after reading just 12% of this MP4. The blue squares show where it looked.
          </p>
        </div>
        <div ref={ref} className="byte-reader" data-running={running}>
          <FileMap step={step} stage={stage} />
          <Connections />
          <div className="read-engine">
            <img src="/badges/mediainfo-light.svg" alt="" />
            <span>MediaInfo</span>
          </div>
          <Connections output />
          <dl className="grid gap-4">
            {results.map(([label, value, path]) => (
              <div className="read-result" key={label} data-pending={label !== "Container" && step === 0}>
                <dt className="text-muted-foreground flex items-center gap-4">
                  <svg
                    aria-hidden="true"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    fill="none"
                  >
                    <path d={path} />
                  </svg>
                  {label}
                </dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  )
}
