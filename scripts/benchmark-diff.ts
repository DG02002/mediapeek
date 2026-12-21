import assert from "node:assert/strict"

import { diffLines } from "../packages/shared/src/diff/index.ts"

const lines = Array.from({ length: 5000 }, (_, i) => `Track ${i}: AVC`)
const before = lines.join("\n")
const cases = {
  identical: lines,
  single: lines.with(2500, "Track 2500: HEVC"),
  scattered: lines.map((line, i) => (i % 50 === 0 ? line.replace("AVC", "HEVC") : line)),
  replaced: lines.map((line) => line.replace("AVC", "HEVC")),
}

for (const [name, input] of Object.entries(cases)) {
  const after = input.join("\n")
  const run = () => diffLines(before, after)
  for (let i = 0; i < 30; i++) run()
  const expected = lines.length + input.filter((line, i) => line !== lines[i]).length
  const timings = Array.from({ length: 101 }, () => {
    const start = performance.now()
    const result = run()
    const elapsed = performance.now() - start
    assert.equal(result.length, expected)
    return elapsed
  }).sort((a, b) => a - b)
  const samples = Array.from({ length: 7 }, () => {
    globalThis.gc?.()
    const initial = process.memoryUsage()
    const rows = run()
    const final = process.memoryUsage()
    assert.equal(rows.length, expected)
    return { buffers: final.arrayBuffers - initial.arrayBuffers, heap: final.heapUsed - initial.heapUsed }
  })
  const median = (key: "buffers" | "heap") => samples.map((sample) => sample[key]).sort((a, b) => a - b)[3]
  process.stdout.write(
    `${name}: ${expected} rows, median ${timings[50].toFixed(3)} ms, p95 ${timings[95].toFixed(3)} ms, median ArrayBuffer delta ${median("buffers")} bytes, median heap delta ${median("heap")} bytes\n`
  )
}
