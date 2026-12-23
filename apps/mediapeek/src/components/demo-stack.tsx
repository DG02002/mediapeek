import { useEffect, useRef } from "react"

import cloudflareTexture from "~/assets/textures/cloudflare.avif"
import mediaInfoTexture from "~/assets/textures/mediainfo.avif"
import mediaPeekTexture from "~/assets/textures/mediapeek.avif"
import webAssemblyTexture from "~/assets/textures/webassembly.avif"

import { cloudflareMark, mediaInfoMark, mediaPeekMark, webAssemblyMark } from "./brand-marks"
import { closedScale, face, onTop, skirt, solid, thickness } from "./isometric"
import { useReadSequence } from "./use-read-sequence"

const layers = [
  {
    name: "MediaPeek",
    brand: "mediapeek",
    texture: mediaPeekTexture,
    text: "Takes your link and turns the result into a report you can read.",
    mark: mediaPeekMark,
    markScale: 3.2,
  },
  {
    name: "Cloudflare",
    brand: "cloudflare",
    texture: cloudflareTexture,
    text: "A Worker fetches only the parts of the file that MediaInfo asks for.",
    mark: cloudflareMark,
    markScale: 3.9,
  },
  {
    name: "mediainfo.js",
    brand: "webassembly",
    texture: webAssemblyTexture,
    text: "Runs MediaInfo as WebAssembly, right inside the Worker.",
    mark: webAssemblyMark,
    markScale: 2.7,
  },
  {
    name: "MediaInfo",
    brand: "mediainfo",
    texture: mediaInfoTexture,
    text: "Finds the container, tracks and codecs in those bytes.",
    mark: mediaInfoMark,
    markScale: 2.9,
  },
]
// Steps: the block lands, turns to show its seams, splits, then the link travels down and the metadata comes back up.
const opening = [1900, 1500, 1000]
const route = [0, 1, 2, 3, 2, 1]
const last = opening.length + route.length - 1
const delay = (step: number) => opening[step] ?? 2800

const motion = 1400
const spacing = 50
const top = 118
const height = 420
const middle = 93
const closedTop = middle - (thickness * closedScale * layers.length) / 2

const glide = (value: number) => (1 - Math.cos(Math.PI * Math.min(1, value))) / 2
const settle = (value: number) => 1 - (1 - Math.min(1, value)) ** 4
const poses = [
  (time: number) => {
    const rest = settle(time / 1000)
    return { turn: (1 - rest) * -2.6, tilt: (1 - rest) * 1.5, scale: 0.04 + rest * 0.96 }
  },
  (time: number) => ({ turn: glide(time / motion) * Math.PI * 2, tilt: 0, scale: 1 }),
]

function Block({ step }: { step: number | undefined }) {
  const ref = useRef<SVGGElement>(null)
  useEffect(() => {
    const block = ref.current
    if (!block) return
    const draw = (pose: ReturnType<(typeof poses)[number]>) => {
      const shape = solid(pose, layers[0].markScale)
      block.querySelector("[data-silhouette]")?.setAttribute("d", shape.silhouette)
      block.querySelector("[data-lid]")?.setAttribute("d", shape.lid)
      block.querySelector("[data-seams]")?.setAttribute("d", shape.seams)
      block.querySelector("[data-mark]")?.setAttribute("transform", shape.mark)
    }
    if (step === undefined) {
      draw(poses[0](0))
      return
    }
    if (step >= poses.length) return
    // Counting from the first painted frame keeps the opening intact when a fast scroll leaves the page busy.
    let begin: number | undefined
    let frame = 0
    const tick = (now: number) => {
      if (begin === undefined) begin = now
      const time = now - begin
      draw(poses[step](time))
      if (time < motion) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [step])
  return (
    <g ref={ref} className="iso-block" transform={`translate(0 ${middle})`}>
      <path data-silhouette className="iso-plate iso-line" />
      <path data-lid className="iso-line" fill="none" />
      <path data-seams className="iso-seams" />
      <g data-mark className="iso-mark" transform="scale(0)">
        {layers[0].mark}
      </g>
    </g>
  )
}

export function DemoStack() {
  const { ref, step, playback } = useReadSequence(last, delay, opening.length)
  const active = step < opening.length ? undefined : route[step - opening.length]
  const phase = playback === "idle" ? "empty" : (["landing", "turning", "open"][step] ?? "open")
  const open = phase === "open"
  return (
    <section aria-labelledby="stack-title" className="px-5 sm:px-10">
      <div className="quiet-background mx-auto max-w-3xl text-center">
        <h2 id="stack-title" className="text-4xl font-medium tracking-tighter text-balance sm:text-6xl">
          How MediaPeek works.
        </h2>
        <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-lg text-balance">
          Your link goes down through four layers. The metadata comes back up as a report.
        </p>
      </div>
      <div ref={ref} className="iso-picture" data-phase={phase}>
        <svg viewBox={`-200 ${-top} 400 ${height}`} className="iso-art" aria-hidden="true">
          <defs>
            <clipPath id="stack-side">
              <path d={skirt} />
            </clipPath>
            <linearGradient id="stack-spectrum" className="iso-spectrum">
              {[0, 0.25, 0.42, 0.55, 0.75, 1].map((offset) => (
                <stop key={offset} offset={offset} />
              ))}
            </linearGradient>
          </defs>
          <Block step={playback === "running" ? step : undefined} />
          <g className="iso-plates">
            {layers
              .map(({ name, brand, texture, mark, markScale }, index) => (
                <g
                  key={name}
                  className="iso-part"
                  data-brand={brand}
                  data-state={active === index ? "active" : active !== undefined && index < active ? "ghost" : "blank"}
                  style={{
                    "--y": `${open ? index * spacing : closedTop + index * thickness * closedScale}px`,
                    "--scale": open ? 1 : closedScale,
                    "--order": index,
                  }}
                >
                  <path d={skirt} className="iso-plate" />
                  {phase !== "empty" && (
                    <g clipPath="url(#stack-side)" className="iso-texture">
                      <image href={texture} x="-230" y="-40" width="460" height="230" />
                    </g>
                  )}
                  <path d={face} className="iso-plate" />
                  <path d={skirt + face} className="iso-line" />
                  <path d={skirt + face} className="iso-dash" />
                  <g className="iso-mark" transform={onTop(markScale)}>
                    {mark}
                  </g>
                </g>
              ))
              .toReversed()}
          </g>
        </svg>
        <ol className="iso-labels">
          {layers.map(({ name, text, brand, mark }, index) => (
            <li
              key={name}
              data-active={index === active}
              data-brand={brand}
              style={{ "--at": `${((top + index * spacing + thickness / 2) / height) * 100}%`, "--order": index }}
            >
              <div className="iso-label">
                <strong>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    {mark}
                  </svg>
                  {name}
                </strong>
                <i aria-hidden="true" />
              </div>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
