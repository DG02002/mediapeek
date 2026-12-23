import { afterEach, expect, it, vi } from "vitest"

import { safeClipboardWrite } from "../clipboard"

const refuse = () => {
  throw new DOMException("Not allowed", "NotAllowedError")
}

function rejectEveryWriteLikeSafari() {
  vi.stubGlobal(
    "ClipboardItem",
    class {
      constructor(readonly data: Record<string, Promise<Blob>>) {}
    }
  )
  vi.stubGlobal("navigator", {
    clipboard: {
      write: ([item]: Array<{ data: Record<string, Promise<Blob>> }>) => item.data["text/plain"].then(refuse, refuse),
    },
  })
}

afterEach(() => vi.unstubAllGlobals())

it("reports why the output failed instead of blaming clipboard access", async () => {
  rejectEveryWriteLikeSafari()
  const failure = new Error("No content found")
  const succeed = vi.fn()
  const fail = vi.fn()
  await safeClipboardWrite(Promise.reject(failure), succeed, fail)
  expect(fail).toHaveBeenCalledExactlyOnceWith(failure)
  expect(succeed).not.toHaveBeenCalled()
})

it("reports blocked access when the output itself is ready", async () => {
  rejectEveryWriteLikeSafari()
  const fail = vi.fn()
  await safeClipboardWrite(Promise.resolve("report"), vi.fn(), fail)
  expect(fail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: "NotAllowedError" }))
})
