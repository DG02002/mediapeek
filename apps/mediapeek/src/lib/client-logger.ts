export const clientLog = {
  error: (entry: { event: string; error: string; format?: string }) =>
    console.error(entry.event, entry.error),
}
