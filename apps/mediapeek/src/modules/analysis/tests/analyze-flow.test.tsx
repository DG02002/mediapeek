import "fake-indexeddb/auto"
import { RouterProvider } from "@tanstack/react-router"
import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { getRouter } from "~/router"

afterEach(() => vi.restoreAllMocks())

function analyze(url: string) {
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
  const writer = writable.getWriter()
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(readable, { headers: { "content-type": "application/x-ndjson" } })
  )
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined)
  window.history.replaceState(null, "", "/app")
  const view = render(<RouterProvider router={getRouter()} />)
  return {
    ...view,
    async submit() {
      const input = await screen.findByRole("textbox", { name: "Media URL" })
      fireEvent.change(input, { target: { value: url } })
      fireEvent.click(screen.getByRole("button", { name: "Analyze URL" }))
    },
    send: (event: object) =>
      writer.write(new TextEncoder().encode(JSON.stringify({ requestId: "request", ...event }) + "\n")),
    close: () => writer.close(),
  }
}

const progress = (stage: string, filename?: string) => ({
  type: "progress",
  stage,
  title: stage,
  message: stage,
  filename,
})
const heading = (name: string) => screen.findByRole("heading", { level: 1, name })

it("shows the connection status until the server names the file, then reveals the report", async () => {
  const flow = analyze("https://example.org/download.aspx?file=token")
  await flow.submit()
  expect(await heading("Connecting to source…")).toBeVisible()
  await flow.send(progress("waiting_for_first_byte", "movie.mkv"))
  expect(await heading("movie.mkv")).toBeVisible()
  expect(screen.queryByText("Connecting to source…")).toBeNull()
  const track = [{ "@type": "General", Format: "Matroska", CompleteName: "movie.mkv" }]
  await flow.send({ type: "success", results: { json: JSON.stringify({ media: { track } }) } })
  await flow.close()
  const container = await screen.findByRole("heading", { name: "Container" })
  expect(container.closest(".report-reveal")).not.toBeNull()
  flow.unmount()
})

it("shows a media filename from the URL without waiting for the server", async () => {
  const flow = analyze("https://example.org/files/clip.mp4?token=1")
  await flow.submit()
  expect(await heading("clip.mp4")).toBeVisible()
  expect(screen.queryByText("Connecting to source…")).toBeNull()
  flow.unmount()
})
