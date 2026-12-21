import { createFileRoute, Outlet, useMatchRoute } from "@tanstack/react-router"

import { Footer } from "~/components/footer"
import { Header } from "~/components/header"
import { seed } from "~/dev/runtime"
import { AnalysisProvider } from "~/modules/analysis/analysis-provider"

function AppLayout() {
  const matchRoute = useMatchRoute()
  const item = matchRoute({ to: "/app/item/$itemId" })
  const compare = matchRoute({ to: "/app/compare" })
  return (
    <AnalysisProvider>
      <div
        className="flex min-h-screen flex-col font-sans has-[[data-not-found]]:[&>header]:hidden has-[[data-not-found]]:[&>footer]:hidden"
        style={compare ? { "--page-max-width": "none" } : undefined}
      >
        <Header sticky={false} />
        <main className={`flex page-width flex-1 flex-col gap-6 py-8 md:py-12 ${item ? "max-md:px-8" : ""}`}>
          <Outlet />
        </main>
        {seed && <seed.SeedControls />}
        <Footer />
      </div>
    </AnalysisProvider>
  )
}

export const Route = createFileRoute("/app")({ component: AppLayout })
