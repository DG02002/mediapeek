import type { CloudflareConfig } from "cf/config"
export default {
  worker: {
    name: "mediapeek-analyzer",
    entrypoint: "./src/index.ts",
    workersDev: false,
    compatibilityDate: "2026-12-20",
    observability: { enabled: true, traces: { enabled: false } },
  },
} satisfies CloudflareConfig
