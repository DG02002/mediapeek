import { bindings } from "cf/config"
import type { CloudflareConfig } from "cf/config"
export default {
  worker: {
    name: "mediapeek",
    entrypoint: "./worker/index.ts",
    compatibilityDate: "2026-12-20",
    assets: { notFoundHandling: "single-page-application", runWorkerFirst: ["/resource/*", "/healthz"] },
    env: {
      ANALYZER: bindings.worker({ worker: "mediapeek-analyzer" }),
      ANALYZE_RATE_LIMITER: bindings.rateLimit({ namespace: "1001", simple: { limit: 30, period: 60 } }),
      APP_ENV: bindings.text("production"),
      TURNSTILE_ENABLED: bindings.text("false"),
      TURNSTILE_SITE_KEY: bindings.text("0x4AAAAAACLSwN-VBqB6mZ1u"),
      COMMIT_HASH: bindings.text(process.env.GITHUB_SHA ?? "local"),
      SERVICE_VERSION: bindings.text(process.env.GITHUB_REF_NAME ?? "dev"),
    },
    compatibilityFlags: ["nodejs_compat"],
    observability: { enabled: true, traces: { enabled: true } },
  },
} satisfies CloudflareConfig
