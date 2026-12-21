import { existsSync, readdirSync, statSync } from "node:fs"
import { extname, join } from "node:path"

const failures: Array<string> = []
function bundle(project: string, folder: string, extensions: ReadonlyArray<string>, limit: number) {
  const root = join("apps", project, ".cloudflare/output/v1/workers/default", folder)
  let bytes = 0
  const files = existsSync(root) ? readdirSync(root, { recursive: true, withFileTypes: true }) : []
  for (const file of files) {
    if (!extensions.includes(extname(file.name))) continue
    const stats = statSync(join(file.parentPath, file.name))
    if (stats.isFile()) bytes += stats.size
  }
  const label = project + " " + folder + " " + extensions[0] + " bytes"
  process.stdout.write([label, bytes.toLocaleString("en-US"), "/", limit.toLocaleString("en-US")].join(" ") + "\n")
  if (!bytes || bytes > limit) failures.push(label)
}

const javascript = [".js", ".mjs", ".cjs"]
bundle("mediapeek-analyzer", "bundle", javascript, 50_000)
bundle("mediapeek", "bundle", javascript, 30_000)
bundle("mediapeek", "assets", javascript, 300_000)
bundle("mediapeek", "assets", [".css"], 45_000)
bundle("mediapeek", "assets", [".woff2", ".woff", ".ttf", ".otf"], 47_000)

if (failures.length) {
  process.stderr.write("Missing or over budget: " + failures.join(", ") + "\n")
  process.exitCode = 1
}
