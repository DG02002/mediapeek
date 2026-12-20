import { cloudflare } from "@cloudflare/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import viteReact from "@vitejs/plugin-react"
import { defineConfig } from "vite"

import analyzer from "../mediapeek-analyzer/cloudflare.config.ts"
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: [
      { find: /^react-dom\/client$/, replacement: "preact/compat/client" },
      { find: /^react-dom$/, replacement: "preact/compat" },
      { find: /^react$/, replacement: "preact/compat" },
      {
        find: /^react\/jsx(-dev)?-runtime$/,
        replacement: "preact/jsx-runtime",
      },
    ],
  },
  build: { target: "es2024", cssTarget: "es2024" },
  plugins: [
    cloudflare({
      auxiliaryWorkers: [
        {
          config: {
            ...analyzer.worker,
            entrypoint: "../mediapeek-analyzer/src/index.ts",
          },
          devOnly: true,
        },
      ],
    }),
    tanstackRouter({ autoCodeSplitting: true }),
    viteReact(),
    tailwindcss(),
  ],
  define: {
    __BUILD_NUMBER__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
})
