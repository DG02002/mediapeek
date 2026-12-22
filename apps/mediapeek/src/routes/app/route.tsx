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
        <Header />
        <main
          className={`flex page-width flex-1 flex-col gap-6 pb-4 md:pb-8 has-[#media-url]:pt-0 ${item ? "md:pt-2" : compare ? "pt-2" : "pt-4 md:pt-8"}`}
        >
          <Outlet />
        </main>
        {seed && <seed.SeedControls />}
        <Footer />
      </div>
    </AnalysisProvider>
  )
}

export const Route = createFileRoute("/app")({ component: AppLayout })
