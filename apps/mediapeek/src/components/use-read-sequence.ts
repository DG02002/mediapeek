import { useEffect, useRef, useState } from "react"

export function useReadSequence(last: number, delay: (step: number) => number) {
  const ref = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(last)
  const [running, setRunning] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof IntersectionObserver === "undefined") return
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
    let visible = false
    function update() {
      const play = visible && !document.hidden && !motion.matches
      setRunning(play)
      if (play) setStep(0)
      else if (motion.matches) setStep(last)
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting && entry.intersectionRatio >= 0.3
        update()
      },
      { threshold: 0.3 }
    )
    observer.observe(element)
    motion.addEventListener("change", update)
    document.addEventListener("visibilitychange", update)
    return () => {
      observer.disconnect()
      motion.removeEventListener("change", update)
      document.removeEventListener("visibilitychange", update)
    }
  }, [last])
  useEffect(() => {
    if (!running) return
    const id = window.setTimeout(() => setStep(step === last ? 0 : step + 1), delay(step))
    return () => window.clearTimeout(id)
  }, [step, running, last, delay])
  return { ref, step, running }
}
