import { lazy, Suspense, useEffect, useRef, useState } from "react"

import type { AsciiMask } from "./gradient-ascii/GradientASCII"
import { createHomeMask } from "./home-ascii-mask"

const GradientASCII = lazy(() => import("./gradient-ascii/GradientASCII"))
const colors = ["#1e3fd8", "#f6f8ff", "#a5d8ff", "#38bdf8"]
const tileHeight = 60 * 18
const spotlight = 17
const spotlightMs = 340

export function HomeASCII() {
  const [count, setCount] = useState(0)
  const [awake, setAwake] = useState(false)
  const [mask] = useState(createHomeMask)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const layer = ref.current
    if (!layer) return
    const main = layer.closest("main")
    if (!main) return
    const reader = main.querySelector(".byte-reader")
    const { state } = mask
    const resize = new ResizeObserver(() => {
      setCount(Math.ceil(layer.clientHeight / tileHeight))
      state.rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
      state.layer = [layer.clientWidth, layer.clientHeight]
      if (reader) {
        const box = reader.getBoundingClientRect()
        state.reader = [box.top - layer.getBoundingClientRect().top + box.height / 2, Math.max(220, box.height * 0.6)]
      }
      mask.redraw()
    })
    resize.observe(main)
    if (reader) resize.observe(reader)
    const pointer = window.matchMedia("(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)")
    let cursor: { x: number; y: number } | undefined
    let frame = 0
    let fade = 0
    let target = 0
    const aim = (radius: number) => {
      setAwake(radius > 0)
      if (radius === target) return
      target = radius
      cancelAnimationFrame(fade)
      const from = state.radius
      const begin = performance.now()
      const step = (now: number) => {
        const left = 1 - Math.min(1, Math.max(0, now - begin) / spotlightMs)
        state.radius = target + (from - target) * left ** 2
        mask.redraw()
        if (left > 0) fade = requestAnimationFrame(step)
      }
      fade = requestAnimationFrame(step)
    }
    const hide = () => {
      cancelAnimationFrame(frame)
      frame = 0
      aim(0)
    }
    const reveal = () => {
      frame = 0
      if (!cursor) return
      const { x, y } = cursor
      const element = document.elementFromPoint(x, y)
      const cutoff = main.querySelector(".sample-frame [data-report-header]")?.getBoundingClientRect().bottom
      if (
        cutoff === undefined ||
        y < cutoff ||
        !element ||
        !main.contains(element) ||
        element.closest(".report-frame, .byte-reader, .iso-picture, .zipper-panel, .home-faq, button, a")
      ) {
        hide()
        return
      }
      const bounds = layer.getBoundingClientRect()
      state.pointer = [x - bounds.left, y - bounds.top]
      state.revealTop = cutoff - bounds.top
      aim(spotlight * state.rem)
      mask.redraw()
    }
    const update = () => {
      if (cursor && !frame) frame = requestAnimationFrame(reveal)
    }
    const leave = () => {
      cursor = undefined
      hide()
    }
    const move = (event: PointerEvent) => {
      if (!pointer.matches || event.pointerType !== "mouse") return
      cursor = { x: event.clientX, y: event.clientY }
      update()
    }
    main.addEventListener("pointermove", move)
    main.addEventListener("pointerleave", leave)
    window.addEventListener("scroll", update)
    return () => {
      resize.disconnect()
      cancelAnimationFrame(frame)
      cancelAnimationFrame(fade)
      main.removeEventListener("pointermove", move)
      main.removeEventListener("pointerleave", leave)
      window.removeEventListener("scroll", update)
    }
  }, [mask])
  return (
    <div ref={ref} aria-hidden="true" className="home-ascii">
      {Array.from({ length: count }, (_, index) => (
        <AsciiTile key={index} paused={!awake} mask={mask.tile(index * tileHeight)} />
      ))}
    </div>
  )
}

function AsciiTile({ paused, mask }: { paused: boolean; mask: AsciiMask }) {
  const ref = useRef<HTMLDivElement>(null)
  const [nearby, setNearby] = useState(false)
  useEffect(() => {
    const tile = ref.current
    if (!tile) return
    const observer = new IntersectionObserver(([entry]) => setNearby(entry.isIntersecting), { rootMargin: "360px 0px" })
    observer.observe(tile)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className="ascii-tile" style={{ "--tile-height": tileHeight + "px" }}>
      {nearby && (
        <Suspense fallback={null}>
          <GradientASCII
            colors={colors}
            shape="horizon"
            characters="01"
            cellSize={18}
            density={0.8}
            horizonFloor={0.22}
            scale={2}
            intro={false}
            speed={0.55}
            maxDpr={1}
            maxFps={20}
            paused={paused}
            mask={mask}
            glow={0}
            mouseInteraction={false}
            gradientOpacity={0.24}
            glyphOpacity={0.95}
            clickEffect="none"
          />
        </Suspense>
      )}
    </div>
  )
}
