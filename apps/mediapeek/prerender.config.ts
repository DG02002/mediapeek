import { createMemoryHistory, RouterProvider } from "@tanstack/react-router"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createServer } from "vite"
import type { Plugin } from "vite"

import type { getRouter } from "./src/router.tsx"

function isRouterFactory(value: unknown): value is typeof getRouter {
  return typeof value === "function"
}

export function prerender(): Plugin {
  return {
    name: "mediapeek-static-pages",
    apply: "build",
    applyToEnvironment: (environment) => environment.name === "client",
    enforce: "post",
    generateBundle: {
      order: "post",
      async handler(_, bundle) {
        const index = bundle["index.html"]
        if (index.type !== "asset") throw new Error("Missing SPA shell")
        const shell = typeof index.source === "string" ? index.source : new TextDecoder().decode(index.source)
        const server = await createServer({
          configFile: false,
          resolve: { tsconfigPaths: true },
          server: { middlewareMode: true, watch: null, hmr: false },
          appType: "custom",
          optimizeDeps: { noDiscovery: true },
        })
        try {
          const factory: unknown = (await server.ssrLoadModule("/src/router.tsx")).getRouter
          if (!isRouterFactory(factory)) {
            throw new Error("Missing router factory")
          }
          for (const path of ["/", "/privacy", "/terms", "/cookies", "/usage", "/licenses"]) {
            const router = factory()
            router.update({ scrollRestoration: false, history: createMemoryHistory({ initialEntries: [path] }) })
            await router.load()
            const html = renderToStaticMarkup(createElement(RouterProvider, { router }))
            const title = html.match(/<title>.*?<\/title>/)?.[0]
            const description = html.match(/<meta name="description"[^>]*>/)?.[0]
            const start = html.indexOf("<div")
            if (!title || !description || start < 0 || !html.includes("<main") || html.includes("<script")) {
              throw new Error("Invalid static page for " + path)
            }
            const source = shell
              .replace("<title>MediaPeek</title>", () => title + description)
              .replace('<div id="root"></div>', () => '<div id="root" data-static>' + html.slice(start) + "</div>")
            this.emitFile({ type: "asset", fileName: (path === "/" ? "home" : path.slice(1)) + ".html", source })
          }
          this.emitFile({ type: "asset", fileName: "_redirects", source: "/ /home 200\n/home / 301\n" })
        } finally {
          await server.close()
        }
      },
    },
  }
}
