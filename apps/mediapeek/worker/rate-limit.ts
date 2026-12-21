export interface RateLimiter {
  limit(input: { key: string }): Promise<{ success: boolean }>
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
      return { success: ++entry.count <= 30 }
    },
  }
}
