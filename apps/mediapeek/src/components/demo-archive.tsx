import { useMediaQuery } from "@base-ui/react/unstable-use-media-query"
import { inspectArchiveEntry } from "@mediapeek/shared/archive"
import { useEffect, useRef } from "react"

import texture from "~/assets/textures/archive.avif"

import { usePlayback } from "./use-read-sequence"

// ZIP header from a DEFLATE ZIP of the sample FLAC recording. Each tooth of the zipper is one of its bytes.
const header = new Uint8Array(
  "504b03041400000008004d85965d3a2f8650565f00000099000009000000546964652e666c6163"
    .match(/../g)
    ?.map((byte) => Number.parseInt(byte, 16)) ?? []
)
const entry = inspectArchiveEntry(header)
const count = (size?: number) => size?.toLocaleString("en-US") ?? ""
const fields = [
  { start: 0, end: 4, letters: 2, value: "PK", text: "Marks a ZIP file" },
  { start: 8, end: 10, letters: 0, value: entry?.compression.toUpperCase() ?? "", text: "How it was packed" },
  {
    start: 18,
    end: 26,
    letters: 0,
    value: `${count(entry?.compressedSize)} → ${count(entry?.uncompressedSize)}`,
    text: "Packed and full size",
  },
  { start: 30, end: 39, letters: 9, value: entry?.name ?? "", text: "The first file inside" },
]
const teeth = Array.from(header, (byte, index) => {
  const field = fields.find(({ start, end }) => index >= start && index < end)
  const hex = byte.toString(16).padStart(2, "0")
  return { hex, field, label: field && index < field.start + field.letters ? String.fromCharCode(byte) : hex }
})

const wide = { width: 1072, height: 400, margin: 48, gap: 92, curve: 190, tooth: 34 }
const compact = { width: 360, height: 420, margin: 14, gap: 118, curve: 80, tooth: 24 }
const timing = { closed: 900, opening: 5200, open: 4200, closing: 1300 }
const total = timing.closed + timing.opening + timing.open + timing.closing
const smooth = (value: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, value)))) / 2
const progress = (time: number) =>
  time < timing.closed + timing.opening
    ? smooth((time - timing.closed) / timing.opening)
    : 1 - smooth((time - timing.closed - timing.opening - timing.open) / timing.closing)

function draw(svg: SVGSVGElement, layout: typeof wide, value: number) {
  const { width, height, margin, gap, curve } = layout
  const pitch = (width - margin * 2) / teeth.length
  const slider = margin + value * (width - margin + curve * 2.4)
  const spread = (x: number) => (x >= slider ? 0 : gap * (1 - Math.exp(-(((slider - x) / curve) ** 2))))
  const xs = Array.from({ length: 61 }, (_, index) => ((width + 40) * index) / 60 - 20).filter((x) => x < slider)
  const edge = (side: number) =>
    [...xs, Math.min(slider, width + 20)].map((x) => `${x.toFixed(1)} ${(height / 2 + side * spread(x)).toFixed(1)}`)
  const opening = value > 0 ? `M${edge(-1).join("L")}L${edge(1).toReversed().join("L")}Z` : ""
  svg.querySelectorAll("[data-opening]").forEach((path) => path.setAttribute("d", opening))
  svg.querySelectorAll<SVGGElement>("[data-tooth]").forEach((tooth, index) => {
    const x = margin + (index + 0.5) * pitch
    tooth.setAttribute("transform", `translate(${x} ${height / 2 + (index % 2 ? 1 : -1) * spread(x)})`)
    const read = value > 0 && x < slider
    if (tooth.dataset.read === String(read)) return
    tooth.dataset.read = String(read)
    const text = tooth.querySelector("text")
    if (text) text.textContent = read ? teeth[index].label : teeth[index].hex
  })
  svg.querySelector("[data-slider]")?.setAttribute("transform", `translate(${slider} ${height / 2})`)
}

function Zipper({ layout, playback }: { layout: typeof wide; playback: ReturnType<typeof usePlayback>["playback"] }) {
  const ref = useRef<SVGSVGElement>(null)
  const { width, height, margin, gap, tooth } = layout
  const pitch = (width - margin * 2) / teeth.length
  const small = layout === compact
  useEffect(() => {
    const svg = ref.current
    if (!svg) return
    if (playback !== "running") {
      draw(svg, layout, playback === "still" ? 1 : 0)
      return
    }
    const begin = performance.now()
    let frame = 0
    let previous = -1
    const tick = (now: number) => {
      const value = progress((now - begin) % total)
      if (value !== previous) draw(svg, layout, value)
      previous = value
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [layout, playback])
  return (
    <svg ref={ref} viewBox={`0 0 ${width} ${height}`} className="zipper" aria-hidden="true">
      <clipPath id="zipper-opening">
        <path data-opening />
      </clipPath>
      <text className="zipper-name" x={small ? 20 : 40} y={small ? 44 : 58}>
        Sounds.zip
      </text>
      <text className="zipper-note" x={width - (small ? 20 : 40)} y={height - (small ? 28 : 38)}>
        The first {header.length} bytes
      </text>
      <g clipPath="url(#zipper-opening)">
        {playback !== "idle" && (
          <image
            href={texture}
            y={height / 2 - gap}
            width={width}
            height={gap * 2}
            preserveAspectRatio="xMidYMid slice"
          />
        )}
        <path data-opening className="zipper-shade" />
        {fields.map(({ start, value, text }, index) => {
          const x = small ? (index % 2 ? width / 2 + 8 : 20) : margin + start * pitch
          const y = height / 2 + (small ? (index < 2 ? -34 : 44) : 6)
          return (
            <g key={text} transform={`translate(${x} ${y})`}>
              <text className="zipper-value">{value}</text>
              <text className="zipper-text" y={small ? 19 : 25}>
                {text}
              </text>
            </g>
          )
        })}
      </g>
      <path data-opening className="zipper-edge" />
      {teeth.map(({ hex, field }, index) => (
        <g
          key={index}
          data-tooth
          data-field={!!field}
          transform={`translate(${margin + (index + 0.5) * pitch} ${height / 2})`}
        >
          <rect
            x={-pitch / 2 + 0.75}
            y={index % 2 ? -8 : 8 - tooth}
            width={pitch - 1.5}
            height={tooth}
            rx={small ? 2.5 : 5}
          />
          {!small && <text y={index % 2 ? 15 : -7}>{hex}</text>}
        </g>
      ))}
      <g data-slider className="zipper-slider" transform={`translate(${margin} ${height / 2})`}>
        <path d="M-20-24Q-20-32-12-32H8Q15-32 17-26L22-8V8L17 26Q15 32 8 32H-12Q-20 32-20 24Z" />
        <path className="zipper-shine" d="M-14-22Q-14-26-10-26H7Q10-26 12-22" />
        <path
          className="zipper-pull"
          fillRule="evenodd"
          d="M14-8L62-14Q80-14 80 0Q80 14 62 14L14 8Q4 7 4 0Q4-7 14-8ZM62-6A6 6 0 1 0 62 6A6 6 0 1 0 62-6Z"
        />
        <rect className="zipper-bridge" x="-6" y="-7" width="22" height="14" rx="7" />
      </g>
    </svg>
  )
}

export function DemoArchive() {
  const { ref, playback } = usePlayback()
  const small = useMediaQuery("(max-width: 40rem)", {})
  if (!entry) return null
  return (
    <section aria-labelledby="archive-title" className="px-5 sm:px-10">
      <div className="quiet-background mx-auto max-w-3xl text-center">
        <h2 id="archive-title" className="text-4xl font-medium tracking-tighter text-balance sm:text-6xl">
          Look inside an archive.
        </h2>
        <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-lg text-balance">
          Paste a ZIP or TAR link and get a report on the first file inside. This ZIP describes its recording in just{" "}
          {entry.dataOffset} bytes.
        </p>
      </div>
      <div ref={ref} className="zipper-panel">
        <Zipper key={small ? "compact" : "wide"} layout={small ? compact : wide} playback={playback} />
        <dl className="sr-only">
          {fields.map(({ value, text }) => (
            <div key={text}>
              <dt>{text}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
