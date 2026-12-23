const weekday = new Intl.DateTimeFormat(undefined, { weekday: "long" })

function dayNumber(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
}

export function groupHistory<T extends { analyzedAt?: string }>(rows: ReadonlyArray<T>, now: Date) {
  const today = dayNumber(now)
  const timestamp = (row: T) => {
    if (!row.analyzedAt) return now.getTime()
    const value = Date.parse(row.analyzedAt)
    return Number.isFinite(value) ? value : -Infinity
  }
  const sorted = rows.toSorted((a, b) => timestamp(b) - timestamp(a))
  return Map.groupBy(sorted, (row) => {
    const date = new Date(timestamp(row))
    const age = today - dayNumber(date)
    if (age <= 0) return "Today"
    if (!Number.isFinite(age) || age >= 7) return "Older"
    return weekday.format(date)
  })
}
