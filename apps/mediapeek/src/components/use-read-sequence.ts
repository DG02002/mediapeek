import { useEffect, useRef, useState } from "react"

const thresholds = Array.from({ length: 21 }, (_, index) => index / 20)

export function usePlayback() {
  const ref = useRef<HTMLDivElement>(null)
  const [playback, setPlayback] = useState<"idle" | "running" | "still">("idle")
  useEffect(() => {
    const element = ref.current
    if (!element || typeof IntersectionObserver === "undefined") return
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
    let visible = false
    function update() {
      setPlayback(motion.matches ? "still" : visible && !document.hidden ? "running" : "idle")
    }
    // A tall picture may never fit half of itself above the line, so filling that area also counts.
    const arrival = new IntersectionObserver(
      ([entry]) => {
        const area = entry.rootBounds?.height ?? window.innerHeight
        if (entry.intersectionRatio < 0.5 && entry.intersectionRect.height < area * 0.9) return
        visible = true
        update()
      },
      { rootMargin: "0px 0px -40% 0px", threshold: thresholds }
    )
    const departure = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) return
      visible = false
      update()
    })
    arrival.observe(element)
    departure.observe(element)
    motion.addEventListener("change", update)
    document.addEventListener("visibilitychange", update)
    return () => {
      arrival.disconnect()
      departure.disconnect()
      motion.removeEventListener("change", update)
      document.removeEventListener("visibilitychange", update)
    }
  }, [])
  return { ref, playback }
}

export function useReadSequence(last: number, delay: (step: number) => number, restart = 0) {
  const { ref, playback } = usePlayback()
  const [previous, setPrevious] = useState(playback)
  const [position, setPosition] = useState(0)
  if (playback !== previous) {
    setPrevious(playback)
    if (playback === "running") setPosition(0)
  }
  const step = playback === "still" ? last : position
  useEffect(() => {
    if (playback !== "running") return
    const id = window.setTimeout(() => setPosition(step === last ? restart : step + 1), delay(step))
    return () => window.clearTimeout(id)
  }, [step, playback, last, delay, restart])
  return { ref, step, playback }
}
