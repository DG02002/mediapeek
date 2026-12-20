import type { CloudflareConfig } from "cf/config"
export default {
  worker: {
    name: "mediapeek-analyzer",
    entrypoint: "./src/index.ts",
    workersDev: false,
    compatibilityDate: "2026-12-20",
    compatibilityFlags: ["nodejs_compat"],
    observability: { enabled: true, traces: { enabled: true } },
  },
} satisfies CloudflareConfig
