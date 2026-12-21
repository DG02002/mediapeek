import { execFileSync } from "node:child_process"
import { readdirSync, realpathSync } from "node:fs"
import { join, relative, sep } from "node:path"

const store = "node_modules/.pnpm"
const root = realpathSync(store)
const cli = "apps/mediapeek/node_modules/cf"
const entries = new Set(["apps/mediapeek/.cloudflare/output/v1", "apps/mediapeek-analyzer/.cloudflare/output/v1", cli])
const links = new Set([cli])

function collect(directory: string) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isSymbolicLink()) links.add(path)
    else if (entry.isDirectory() && entry.name.startsWith("@")) collect(path)
  }
}

for (const link of links) {
  const [name] = relative(root, realpathSync(link)).split(sep)
  if (!name || name === "..") throw Error("Dependency outside pnpm store: " + link)
  const path = join(store, name)
  if (entries.has(path)) continue
  entries.add(path)
  collect(join(path, "node_modules"))
}
execFileSync("tar", ["-czf", "release.tar.gz", ...entries], {
  stdio: "inherit",
  env: { ...process.env, COPYFILE_DISABLE: "1" },
})
