import { spawnSync } from "node:child_process"

const args = process.argv.slice(2)
if (args[0] === "seed") {
  args.shift()
  process.env.VITE_DEV_SEED = "1"
}
const result = spawnSync("pnpm", ["--filter", "mediapeek", "dev", ...args], { stdio: "inherit" })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
