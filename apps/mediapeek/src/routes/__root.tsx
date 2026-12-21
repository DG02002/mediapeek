import { createRootRoute, Link, HeadContent, Outlet } from "@tanstack/react-router"

import { Footer } from "~/components/footer"
import { Header } from "~/components/header"
import { RouteAnnouncer } from "~/components/route-announcer"
import { ThemeProvider } from "~/components/theme-provider"
import { Button, buttonVariants } from "~/components/ui/button"
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent } from "~/components/ui/empty"
import { ToastProvider } from "~/components/ui/toast"
import { TooltipProvider } from "~/components/ui/tooltip"

function PageMessage({ failed = false }: { failed?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="grid flex-1 place-items-center p-6" role={failed ? "alert" : undefined}>
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              <h1>{failed ? "Unable to open this page" : "Page not found"}</h1>
            </EmptyTitle>
            <EmptyDescription>
              {failed
                ? "Reload the page to try again, or return to the home page."
                : "The requested URL does not exist or is no longer available."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <div className="flex flex-wrap justify-center gap-2">
              {failed ? (
                <>
                  <Button onClick={() => window.location.reload()}>Reload</Button>
                  <a className={buttonVariants({ variant: "outline" })} href="/">
                    Return home
                  </a>
                </>
              ) : (
                <>
                  <Link className={buttonVariants({ variant: "outline" })} to="/">
                    Back to Home
                  </Link>
                  <Link className={buttonVariants()} to="/app">
                    Open App
                  </Link>
                </>
              )}
            </div>
          </EmptyContent>
        </Empty>
      </main>
      <Footer />
      <title>{failed ? "Page error - MediaPeek" : "404 - MediaPeek"}</title>
    </div>
  )
}
function App() {
  return (
    <ThemeProvider>
      <HeadContent />
      <TooltipProvider>
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      </TooltipProvider>
      <RouteAnnouncer />
    </ThemeProvider>
  )
}
export const Route = createRootRoute({
  component: App,
  notFoundComponent: () => <PageMessage />,
  errorComponent: () => (
    <ThemeProvider>
      <TooltipProvider>
        <PageMessage failed />
      </TooltipProvider>
    </ThemeProvider>
  ),
})
