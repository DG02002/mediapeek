import { readFileSync } from "node:fs"
import { URL } from "node:url"

import { cloudflare } from "@cloudflare/vite-plugin"
import { defineConfig } from "vite"

const vendor = readFileSync(new URL("./src/mediainfo/lib/MediaInfoModule.wasm", import.meta.url))
const release = readFileSync(new URL(import.meta.resolve("mediainfo.js/MediaInfoModule.wasm")))
if (!vendor.equals(release)) throw new Error("Vendored MediaInfo WASM differs from the pinned release")

export default defineConfig({ plugins: [cloudflare()], build: { minify: true } })
