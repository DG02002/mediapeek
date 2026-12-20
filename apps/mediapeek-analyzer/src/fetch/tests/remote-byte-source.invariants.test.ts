import { expect, it } from "vitest"

import { updateRangeCache } from "../remote-byte-source"
import type { RangeCache } from "../remote-byte-source"

it("exhausts touches, replacements and insertions under cache and download limits", () => {
  const queue: Array<RangeCache> = [
    { chunks: new Map(), bytes: 0, remaining: 5 },
  ]
  const seen = new Set<string>()
  for (const state of queue) {
    const key = JSON.stringify([
      state.remaining,
      ...Array.from(state.chunks, ([id, value]) => [id, value.length]),
    ])
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    for (const id of [0, 1, 2]) {
      for (const length of [0, 1, 2]) {
        const incoming = length ? new Uint8Array(length) : undefined
        if (length > state.remaining) {
          expect(() => updateRangeCache(state, id, incoming, 3)).toThrow(
            /budget/
          )
          continue
        }
        const next = updateRangeCache(state, id, incoming, 3)
        const expected = Array.from(state.chunks.keys()).filter(
          (value) => value !== id
        )
        if (length || state.chunks.has(id)) {
          expected.push(id)
        }
        const sum = () =>
          expected.reduce(
            (total, value) =>
              total +
              ((value === id ? incoming : undefined) ??
                state.chunks.get(value))!.length,
            0
          )
        while (sum() > 3) {
          expected.shift()
        }
        expect([...next.chunks.keys()]).toEqual(expected)
        expect(next.bytes).toBe(sum())
        expect(next.remaining).toBe(state.remaining - length)
        queue.push(next)
      }
    }
  }
})
