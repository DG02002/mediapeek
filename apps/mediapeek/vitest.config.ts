import { cloudflareTest } from "@cloudflare/vitest-plugin"
import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest({
            config: true,
            miniflare: {
              serviceBindings: { ANALYZER: async () => new Response(null) },
            },
          }),
        ],
        test: { name: "workerd", include: ["worker/*.workerd.test.ts"] },
      },
      {
        extends: true,
        test: {
          name: "client",
          environment: "jsdom",
          setupFiles: ["./src/test/setup.ts"],
          include: ["src/**/*.test.tsx", "src/**/media-export.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "node",
          include: ["src/**/*.test.ts", "worker/*.prop.test.ts"],
          exclude: ["src/**/media-export.test.ts"],
        },
      },
    ],
  },
})
