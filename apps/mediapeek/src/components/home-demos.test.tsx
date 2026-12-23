import { act, render, screen, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { DemoArchive } from "./demo-archive"
import { DemoMediaReads } from "./demo-media-reads"
import { DemoStack } from "./demo-stack"

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function playWhenVisible() {
  vi.useFakeTimers()
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private readonly notify: (entries: Array<object>) => void) {}
      observe() {
        this.notify([{ isIntersecting: true, intersectionRatio: 1 }])
      }
      disconnect() {}
    }
  )
}

it("opens the blank block, lights each layer down and back up, then loops", () => {
  playWhenVisible()
  render(<DemoStack />)
  const items = within(screen.getByRole("region", { name: "How MediaPeek works." })).getAllByRole("listitem")
  expect(items.map((item) => item.querySelector("strong")?.textContent)).toEqual([
    "MediaPeek",
    "Cloudflare",
    "mediainfo.js",
    "MediaInfo",
  ])
  const lit = () => items.findIndex((item) => item.dataset.active === "true")
  const visited = [lit()]
  for (let time = 0; time < 22_000; time += 100) {
    act(() => {
      vi.advanceTimersByTime(100)
    })
    if (visited.at(-1) !== lit()) visited.push(lit())
  }
  expect(visited).toEqual([-1, 0, 1, 2, 3, 2, 1, 0])
  expect(screen.queryByRole("button")).toBeNull()
})

it("starts the landing from its first frame whenever the picture is reached", () => {
  vi.useFakeTimers()
  const observers: Array<(entries: Array<object>) => void> = []
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(notify: (entries: Array<object>) => void) {
        observers.push(notify)
      }
      observe() {}
      disconnect() {}
    }
  )
  const { container } = render(<DemoStack />)
  const show = (ratio: number) => {
    act(() => {
      for (const notify of observers) {
        notify([{ isIntersecting: ratio > 0, intersectionRatio: ratio, intersectionRect: { height: ratio * 100 } }])
      }
    })
  }
  const widthAfter = (time: number) => {
    act(() => {
      vi.advanceTimersByTime(time)
    })
    const outline = container.querySelector("[data-silhouette]")?.getAttribute("d") ?? ""
    const across = outline
      .slice(1, -1)
      .split("L")
      .map((point) => Number(point.split(" ")[0]))
    return Math.max(...across) - Math.min(...across)
  }
  widthAfter(5000)
  for (let visit = 0; visit < 2; visit += 1) {
    show(1)
    expect(widthAfter(20)).toBeLessThan(60)
    expect(widthAfter(1500)).toBeGreaterThan(250)
    show(0)
  }
})

it("waits until the picture is reached, then plays until it has left the screen", () => {
  const observers: Array<(entries: Array<object>) => void> = []
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(notify: (entries: Array<object>) => void) {
        observers.push(notify)
      }
      observe() {}
      disconnect() {}
    }
  )
  const { container } = render(<DemoMediaReads />)
  const playbackAt = (ratio: number) => {
    const entry = { isIntersecting: ratio > 0, intersectionRatio: ratio, intersectionRect: { height: ratio * 100 } }
    act(() => {
      for (const notify of observers) notify([entry])
    })
    return container.querySelector<HTMLElement>("[data-playback]")?.dataset.playback
  }
  expect([0, 0.4, 0.7, 0.4, 0, 0.4].map(playbackAt)).toEqual(["idle", "idle", "running", "running", "idle", "idle"])
})

it("lists what MediaInfo learns from the parts it reads", () => {
  render(<DemoMediaReads />)
  const section = within(screen.getByRole("region", { name: "How MediaInfo reads a file." }))
  expect(section.getAllByRole("term").map((item) => item.textContent)).toEqual(["MPEG-4", "AVC", "MP3", "x264"])
})

it("describes the archived file from its real header", () => {
  render(<DemoArchive />)
  const section = within(screen.getByRole("region", { name: "Look inside an archive." }))
  expect(section.getAllByRole("definition").map((item) => item.textContent)).toEqual([
    "PK",
    "DEFLATE",
    "24,406 → 39,168",
    "Tide.flac",
  ])
})
