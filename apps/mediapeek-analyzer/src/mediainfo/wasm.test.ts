import { readFile } from "node:fs/promises"
import { URL } from "node:url"

import { expect, it } from "vitest"

it("ships the exact parser from the pinned MediaInfo release", async () => {
  const [vendor, release] = await Promise.all([
    readFile(new URL("./lib/MediaInfoModule.wasm", import.meta.url)),
    readFile(new URL(import.meta.resolve("mediainfo.js/MediaInfoModule.wasm"))),
  ])
  expect(vendor.equals(release)).toBe(true)
})
