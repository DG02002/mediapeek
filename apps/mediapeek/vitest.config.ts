import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "client",
          environment: "jsdom",
          setupFiles: ["./app/test/setup.ts"],
          include: ["app/**/*.test.tsx", "app/**/media-export.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "node",
          include: ["app/**/*.test.ts"],
          exclude: ["app/**/media-export.test.ts"],
        },
      },
    ],
  },
})
