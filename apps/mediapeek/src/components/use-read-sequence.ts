import { useEffect, useRef, useState } from "react"

const reached = 0.7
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
    const observer = new IntersectionObserver(
      ([entry]) => {
        const arrived =
          entry.intersectionRatio >= reached || entry.intersectionRect.height >= window.innerHeight * reached
        visible = entry.isIntersecting && (visible || arrived)
        update()
      },
      { threshold: thresholds }
    )
    observer.observe(element)
    motion.addEventListener("change", update)
    document.addEventListener("visibilitychange", update)
    return () => {
      observer.disconnect()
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
