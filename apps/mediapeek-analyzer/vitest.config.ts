import { cloudflareTest } from "@cloudflare/vitest-plugin"
import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    fsModuleCache: true,
    clearMocks: true,
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          globals: true,
          environment: "node",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.workerd.test.ts"],
        },
      },
      {
        extends: true,
        plugins: [cloudflareTest({ config: true })],
        test: { name: "workerd", globals: true, include: ["src/**/*.workerd.test.ts"] },
      },
    ],
  },
})
