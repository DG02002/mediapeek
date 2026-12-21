import { expect, it } from "vitest"

import { groupHistory } from "../history-groups"

const entry = (day: number) => ({ analyzedAt: new Date(2026, 2, day, 23, 59).toISOString() })
const weekday = (day: number) => new Date(2026, 2, day).toLocaleDateString(undefined, { weekday: "long" })

it("groups by local calendar day with the seventh day in Older, newest first", () => {
  const now = new Date(2026, 2, 11, 0, 1)
  const current = { analyzedAt: now.toISOString() }
  const groups = groupHistory([entry(1), entry(5), current, entry(4), entry(10)], now)
  expect([...groups]).toEqual([
    ["Today", [current]],
    [weekday(10), [entry(10)]],
    [weekday(5), [entry(5)]],
    ["Older", [entry(4), entry(1)]],
  ])
})
