import { bindings } from "cf/config"
import type { CloudflareConfig, ConfigContext } from "cf/config"
export default function config({ mode }: ConfigContext): CloudflareConfig {
  return {
    worker: {
      name: "mediapeek",
      entrypoint: "./worker/index.ts",
      compatibilityDate: "2026-12-20",
      assets: { notFoundHandling: "single-page-application", runWorkerFirst: ["/resource/*", "/healthz"] },
      env: {
        ANALYZER: bindings.worker({ worker: "mediapeek-analyzer" }),
        ANALYZE_RATE_LIMITER: bindings.rateLimit({ namespace: "1001", simple: { limit: 30, period: 60 } }),
        APP_ENV: bindings.text(mode === "development" ? "development" : "production"),
        TURNSTILE_ENABLED: bindings.text("false"),
        COMMIT_HASH: bindings.text(process.env.GITHUB_SHA ?? "local"),
        SERVICE_VERSION: bindings.text(process.env.GITHUB_REF_NAME ?? "dev"),
      },
      observability: { enabled: true, traces: { enabled: false } },
    },
  }
}
