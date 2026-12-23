import { lazy, Suspense, useEffect, useRef, useState } from "react"

const GradientASCII = lazy(() => import("./gradient-ascii/GradientASCII"))
const colors = ["#1e3fd8", "#f6f8ff", "#a5d8ff", "#38bdf8"]
const tileHeight = 60 * 18

export function HomeASCII() {
  const [count, setCount] = useState(0)
  const [awake, setAwake] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const layer = ref.current
    if (!layer) return
    const main = layer.closest("main")
    if (!main) return
    const left = Math.random() < 0.5
    layer.style.setProperty("--first-x", left ? "8%" : "92%")
    layer.style.setProperty("--second-x", left ? "92%" : "8%")
    layer.style.setProperty("--first-y", 24 + Math.random() * 10 + "%")
    layer.style.setProperty("--second-y", 68 + Math.random() * 10 + "%")
    const reader = main.querySelector(".byte-reader")
    const resize = new ResizeObserver(() => {
      setCount(Math.ceil(layer.clientHeight / tileHeight))
      if (!reader) return
      const box = reader.getBoundingClientRect()
      layer.style.setProperty("--reader-y", box.top - layer.getBoundingClientRect().top + box.height / 2 + "px")
      layer.style.setProperty("--reader-radius", Math.max(220, box.height * 0.6) + "px")
    })
    resize.observe(main)
    if (reader) resize.observe(reader)
    const pointer = window.matchMedia("(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)")
    let cursor: { x: number; y: number } | undefined
    let frame = 0
    const hide = () => {
      cancelAnimationFrame(frame)
      frame = 0
      layer.style.setProperty("--ascii-radius", "0px")
      setAwake(false)
    }
    const reveal = () => {
      frame = 0
      if (!cursor) return
      const { x, y } = cursor
      const target = document.elementFromPoint(x, y)
      const cutoff = main.querySelector(".sample-frame [data-report-header]")?.getBoundingClientRect().bottom
      if (
        cutoff === undefined ||
        y < cutoff ||
        !target ||
        !main.contains(target) ||
        target.closest(".report-frame, .byte-reader, .iso-picture, .zipper-panel, .home-faq, button, a")
      ) {
        hide()
        return
      }
      const bounds = layer.getBoundingClientRect()
      layer.style.setProperty("--pointer-x", x - bounds.left + "px")
      layer.style.setProperty("--reveal-top", cutoff - bounds.top + "px")
      layer.style.setProperty("--pointer-y", y - bounds.top + "px")
      layer.style.setProperty("--ascii-radius", "17rem")
      setAwake(true)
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
      main.removeEventListener("pointermove", move)
      main.removeEventListener("pointerleave", leave)
      window.removeEventListener("scroll", update)
    }
  }, [])
  return (
    <div ref={ref} aria-hidden="true" className="home-ascii">
      {Array.from({ length: count }, (_, index) => (
        <AsciiTile key={index} paused={!awake} />
      ))}
    </div>
  )
}

function AsciiTile({ paused }: { paused: boolean }) {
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
