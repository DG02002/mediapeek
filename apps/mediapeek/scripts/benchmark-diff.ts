import assert from "node:assert/strict"

import { parseReportDiff } from "../src/modules/compare/parse-report-diff.ts"

const lines = Array.from({ length: 5000 }, (_, i) => `Track ${i}: AVC`)
const before = { name: "before.txt", contents: lines.join("\n") }
const cases = {
  identical: lines,
  single: lines.with(2500, "Track 2500: HEVC"),
  scattered: lines.map((line, i) => (i % 50 === 0 ? line.replace("AVC", "HEVC") : line)),
  replaced: lines.map((line) => line.replace("AVC", "HEVC")),
}

for (const [name, input] of Object.entries(cases)) {
  const after = { name: "after.txt", contents: input.join("\n") }
  const run = () => parseReportDiff({ oldFile: before, newFile: after })
  const repeats = name === "replaced" ? 5 : 101
  run()
  const expected = input.filter((line, i) => line !== lines[i]).length
  const verify = (result: ReturnType<typeof run>) => {
    assert.equal(
      result.hunks.reduce((sum, hunk) => sum + hunk.additionLines, 0),
      expected
    )
    assert.equal(
      result.hunks.reduce((sum, hunk) => sum + hunk.deletionLines, 0),
      expected
    )
  }
  const timings = Array.from({ length: repeats }, () => {
    const start = performance.now()
    const result = run()
    const elapsed = performance.now() - start
    verify(result)
    return elapsed
  }).sort((a, b) => a - b)
  const samples = Array.from({ length: 7 }, () => {
    globalThis.gc?.()
    const initial = process.memoryUsage()
    const rows = run()
    const final = process.memoryUsage()
    verify(rows)
    return { buffers: final.arrayBuffers - initial.arrayBuffers, heap: final.heapUsed - initial.heapUsed }
  })
  const median = (key: "buffers" | "heap") => samples.map((sample) => sample[key]).sort((a, b) => a - b)[3]
  process.stdout.write(
    `${name}: ${expected} changed lines, median ${timings[Math.floor(repeats / 2)].toFixed(3)} ms, median ArrayBuffer delta ${median("buffers")} bytes, median heap delta ${median("heap")} bytes\n`
  )
}
