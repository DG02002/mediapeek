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
      let entry = windows.get(key)
      if (!entry || entry.expires <= now) {
        windows.delete(key)
        if (windows.size >= capacity) {
          const oldest = windows.keys().next()
          if (!oldest.done) {
            windows.delete(oldest.value)
          }
        }
        entry = { expires: now + 60_000, count: 0 }
        windows.set(key, entry)
      }
      return { success: ++entry.count <= 30 }
    },
  }
}
