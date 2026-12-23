export interface RateLimiter {
  limit(input: { key: string }): Promise<{ success: boolean }>
}
// One IPv6 connection owns a whole /64, so counting full addresses would let it start over with each new one.
export function clientKey(address: string | null) {
  if (!address?.includes(":")) return address ?? "unknown"
  const [head, tail = ""] = address.split("::")
  const start = head.split(":").filter(Boolean)
  const end = tail.split(":").filter(Boolean)
  const groups = [...start, ...Array<string>(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end]
  return groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":")
}
export function developmentLimiter(capacity = 4000) {
  const windows = new Map<string, { expires: number; count: number }>()
  return {
    get size() {
      return windows.size
    },
    async limit({ key }: { key: string }) {
      const now = Date.now()
      const previous = windows.get(key)
      if (previous && previous.expires <= now) windows.delete(key)
      const entry = windows.getOrInsert(key, { expires: now + 60_000, count: 0 })
      if (windows.size > capacity) {
        const oldest = windows.keys().next()
        if (!oldest.done) windows.delete(oldest.value)
      }
      return { success: ++entry.count <= 10 }
    },
  }
}
