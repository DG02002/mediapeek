export const seed =
  import.meta.env.DEV && import.meta.env.VITE_DEV_SEED === "1" && typeof window !== "undefined"
    ? await import("~/dev/seed")
    : undefined
