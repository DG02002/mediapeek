import { cloudflare } from "@cloudflare/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import viteReact from "@vitejs/plugin-react"
import { cn } from "cn/vite"
import { defineConfig } from "vite"

import analyzer from "../mediapeek-analyzer/cloudflare.config.ts"
import { prerender } from "./prerender.config.ts"
export default defineConfig({
  resolve: { tsconfigPaths: true },
  build: { modulePreload: { polyfill: false }, target: "es2024", cssTarget: "es2024" },
  plugins: [
    cloudflare({
      auxiliaryWorkers: [
        { config: { ...analyzer.worker, entrypoint: "../mediapeek-analyzer/src/index.ts" }, devOnly: true },
      ],
    }),
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    viteReact({ compiler: true }),
    tailwindcss(),
    prerender(),
    cn({ content: ["src/**/*.{ts,tsx}"], out: "src/lib/cn-tables.ts" }),
  ],
  define: { __BUILD_NUMBER__: JSON.stringify(new Date().toISOString().slice(0, 10)) },
})
