import { appendFileSync, existsSync, readdirSync, statSync } from "node:fs"
import { extname, join } from "node:path"

const rows = ["## Build sizes", "", "| Project | Output | Type | Bytes |", "| --- | --- | --- | ---: |"]
function bundle(project: string, folder: string, extensions: ReadonlyArray<string>) {
  const root = join("apps", project, ".cloudflare/output/v1/workers/default", folder)
  let bytes = 0
  const files = existsSync(root) ? readdirSync(root, { recursive: true, withFileTypes: true }) : []
  for (const file of files) {
    if (!extensions.includes(extname(file.name))) continue
    const stats = statSync(join(file.parentPath, file.name))
    if (stats.isFile()) bytes += stats.size
  }
  rows.push(["", project, folder, extensions[0], bytes.toLocaleString("en-US"), ""].join(" | ").trim())
  if (!bytes) {
    process.stderr.write("Missing build output for " + project + " " + folder + " " + extensions[0] + "\n")
    process.exitCode = 1
  }
}

const javascript = [".js", ".mjs", ".cjs"]
bundle("mediapeek-analyzer", "bundle", javascript)
bundle("mediapeek", "bundle", javascript)
bundle("mediapeek", "assets", javascript)
bundle("mediapeek", "assets", [".css"])
bundle("mediapeek", "assets", [".woff2", ".woff", ".ttf", ".otf"])
const summary = rows.join("\n") + "\n"
process.stdout.write(summary)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary)
