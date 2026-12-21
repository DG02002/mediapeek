import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { collapseDiffLines, diffLines, toSideBySideDiffRows } from "../index"

const kindsOf = (rows: ReadonlyArray<{ kind: string }>) => rows.map((row) => row.kind)

describe("diffLines", () => {
  it("keeps blank lines and standalone carriage returns across mixed line endings", () => {
    const mixed = "a\r\n\nb\rc\n"
    const expected = ["a", "", "b\rc"]
    for (const after of [mixed, "a\n\nb\rc\r\n"]) {
      const rows = diffLines(mixed, after)
      expect(rows.map((row) => row.text)).toEqual(expected)
      expect(kindsOf(rows)).toEqual(["context", "context", "context"])
    }
  })

  it("returns a dense result at the line limit", () => {
    const lines = Array.from({ length: 5000 }, (_, i) => String(i))
    const rows = diffLines(lines.join("\n"), lines.with(2500, "changed").join("\n"))
    expect(rows).toHaveLength(5001)
    expect(rows.at(-1)).toEqual({ kind: "context", text: "4999", beforeNumber: 5000, afterNumber: 5000 })
  })

  it("returns context rows with aligned numbers for identical content", () => {
    const rows = diffLines("alpha\nbeta\n", "alpha\nbeta\n")

    expect(rows).toEqual([
      { kind: "context", beforeNumber: 1, afterNumber: 1, text: "alpha" },
      { kind: "context", beforeNumber: 2, afterNumber: 2, text: "beta" },
    ])
  })

  it("marks removed and added rows around a changed line", () => {
    const rows = diffLines("alpha\nbeta\ngamma\n", "alpha\nbeta two\ngamma\n")

    expect(kindsOf(rows)).toEqual(["context", "removed", "added", "context"])
    expect(rows[1]).toMatchObject({ beforeNumber: 2, afterNumber: null })
    expect(rows[2]).toMatchObject({ beforeNumber: null, afterNumber: 2 })
  })

  it("handles empty content on either side", () => {
    expect(diffLines("", "alpha\n")).toEqual([{ kind: "added", beforeNumber: null, afterNumber: 1, text: "alpha" }])
    expect(diffLines("alpha\n", "")).toEqual([{ kind: "removed", beforeNumber: 1, afterNumber: null, text: "alpha" }])
    expect(diffLines("", "")).toEqual([])
  })

  it("ignores a trailing newline instead of emitting an empty final line", () => {
    expect(diffLines("alpha", "alpha\n")).toEqual([{ kind: "context", beforeNumber: 1, afterNumber: 1, text: "alpha" }])
  })

  it("falls back to a full replacement beyond the line limit", () => {
    const before = Array.from({ length: 4 }, (_, index) => `old-${String(index)}`).join("\n")

    const after = Array.from({ length: 3 }, (_, index) => `new-${String(index)}`).join("\n")

    const rows = diffLines(before, after, { maxLines: 2 })

    expect(kindsOf(rows)).toEqual(["removed", "removed", "removed", "removed", "added", "added", "added"])
  })
})

describe("collapseDiffLines", () => {
  it("keeps rows unchanged when nothing changed", () => {
    const rows = diffLines("alpha\nbeta\n", "alpha\nbeta\n")

    expect(collapseDiffLines(rows)).toEqual(rows)
  })

  it("collapses long unchanged runs into gap rows", () => {
    const before = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"].join("\n")

    const after = before.replace("six", "six changed")
    const rows = collapseDiffLines(diffLines(before, after), { context: 1 })

    expect(rows.filter((row) => row.kind === "gap")).toEqual([
      { kind: "gap", hiddenCount: 4 },
      { kind: "gap", hiddenCount: 4 },
    ])
    expect(kindsOf(rows)).toEqual(["gap", "context", "removed", "added", "context", "gap"])
  })

  it("keeps every row when changes are closer than the context size", () => {
    const rows = diffLines("alpha\nbeta\n", "alpha\nbeta two\n")

    expect(collapseDiffLines(rows, { context: 3 })).toEqual(rows)
  })
})

describe("toSideBySideDiffRows", () => {
  it("pairs changed lines and keeps context aligned", () => {
    const rows = collapseDiffLines(diffLines("before one\nstays\nbefore two", "after one\nstays\nafter two"))

    expect(toSideBySideDiffRows(rows)).toEqual([
      {
        kind: "change",
        before: { kind: "removed", beforeNumber: 1, afterNumber: null, text: "before one" },
        after: { kind: "added", beforeNumber: null, afterNumber: 1, text: "after one" },
      },
      {
        kind: "context",
        before: { kind: "context", beforeNumber: 2, afterNumber: 2, text: "stays" },
        after: { kind: "context", beforeNumber: 2, afterNumber: 2, text: "stays" },
      },
      {
        kind: "change",
        before: { kind: "removed", beforeNumber: 3, afterNumber: null, text: "before two" },
        after: { kind: "added", beforeNumber: null, afterNumber: 3, text: "after two" },
      },
    ])
  })

  it("leaves unmatched changed lines empty on the other side", () => {
    const rows = collapseDiffLines(diffLines("one\ntwo", "one"))

    expect(toSideBySideDiffRows(rows)).toEqual([
      {
        kind: "context",
        before: { kind: "context", beforeNumber: 1, afterNumber: 1, text: "one" },
        after: { kind: "context", beforeNumber: 1, afterNumber: 1, text: "one" },
      },
      { kind: "change", before: { kind: "removed", beforeNumber: 2, afterNumber: null, text: "two" }, after: null },
    ])
  })
})

function lcsLength(left: Array<string>, right: Array<string>) {
  const lengths = new Uint32Array(right.length + 1)
  for (const text of left) {
    let previous = 0
    right.forEach((value, index) => {
      const saved = lengths[index + 1]
      lengths[index + 1] = text === value ? previous + 1 : Math.max(lengths[index], saved)
      previous = saved
    })
  }
  return lengths[right.length]
}

it("reconstructs both inputs with a shortest edit script across newline conventions", () => {
  const lines = fc.array(fc.constantFrom("alpha", "beta", "gamma", "δ"), { maxLength: 40 })
  fc.assert(
    fc.property(lines, lines, (left, right) => {
      const rows = diffLines(left.join("\r\n"), right.join("\n"))
      expect(rows.filter((row) => row.kind !== "added").map((row) => row.text)).toEqual(left)
      expect(rows.filter((row) => row.kind !== "removed").map((row) => row.text)).toEqual(right)
      expect(rows.filter((row) => row.kind === "context")).toHaveLength(lcsLength(left, right))
      const collapsed = collapseDiffLines(rows)
      const changed = rows.filter((row) => row.kind !== "context")
      expect(collapsed.filter((row) => row.kind !== "gap" && row.kind !== "context")).toEqual(changed)
      const sides = toSideBySideDiffRows(rows)
      expect(sides.flatMap((row) => (row.before ? [row.before.beforeNumber] : []))).toEqual(left.map((_, i) => i + 1))
      expect(sides.flatMap((row) => (row.after ? [row.after.afterNumber] : []))).toEqual(right.map((_, i) => i + 1))
      expect(collapsed.reduce((count, row) => count + (row.kind === "gap" ? row.hiddenCount : 1), 0)).toBe(rows.length)
    }),
    { seed: 1234, numRuns: 1000 }
  )
})

it("distinguishes colliding lines and preserves shared context in large replacements", () => {
  const length = 150
  const lines = (prefix: string) => Array.from({ length }, (_, i) => prefix + String(i))
  const left = lines("Aa")
  const right = lines("BB")
  const compare = () => diffLines(["start", ...left, "end"].join("\n"), ["start", ...right, "end"].join("\n"))
  expect(kindsOf(compare())).toEqual(["context", ...Array(150).fill("removed"), ...Array(150).fill("added"), "context"])
  right[75] = left[60]
  expect(
    compare()
      .filter((row) => row.kind === "context")
      .map((row) => row.text)
  ).toEqual(["start", "Aa60", "end"])
})

it("keeps a longest ordered set of matching lines across sparse moves and dense repetitions", () => {
  for (const unique of [4, 190]) {
    const lines = Array.from({ length: 200 }, (_, i) => String(i % unique))
    const moved = lines.toReversed()
    const rows = diffLines(lines.join("\n"), moved.join("\n"))
    expect(rows.filter((row) => row.kind !== "added").map((row) => row.text)).toEqual(lines)
    expect(rows.filter((row) => row.kind !== "removed").map((row) => row.text)).toEqual(moved)
    expect(rows.filter((row) => row.kind === "context")).toHaveLength(lcsLength(lines, moved))
  }
})
