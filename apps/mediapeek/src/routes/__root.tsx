import {
  createRootRoute,
  Link,
  HeadContent,
  Outlet,
} from "@tanstack/react-router"

import { Footer } from "~/components/footer"
import { Header } from "~/components/header"
import { RouteAnnouncer } from "~/components/route-announcer"
import { ThemeProvider } from "~/components/theme-provider"
import { Toaster } from "~/components/ui/sonner"
import { TooltipProvider } from "~/components/ui/tooltip"
import { useMediaQuery } from "~/hooks/use-media-query"
const NotFoundPage = () => (
  <div className="flex min-h-screen flex-col font-sans">
    <Header />
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-16 text-center sm:px-12">
      <p className="text-muted-foreground text-sm tracking-wider uppercase">
        404
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
        Page not found
      </h1>
      <p className="text-muted-foreground mt-4 max-w-xl text-base leading-relaxed">
        The requested URL does not exist or is no longer available.
      </p>
      <p className="mt-8">
        <Link className="underline underline-offset-2" to="/" viewTransition>
          Back to MediaPeek Home
        </Link>
      </p>
    </main>
    <Footer />
    <title>404 - MediaPeek</title>
  </div>
)

function App() {
  const mobile = useMediaQuery("(max-width: 640px)")
  return (
    <ThemeProvider>
      <HeadContent />
      <TooltipProvider>
        <Outlet />
        <Toaster position={mobile ? "top-center" : "bottom-right"} />
      </TooltipProvider>
      <RouteAnnouncer />
    </ThemeProvider>
  )
}
export const Route = createRootRoute({
  component: App,
  notFoundComponent: NotFoundPage,
  errorComponent: () => (
    <main role="alert">
      Unable to open this page. <a href="/">Return home</a>
    </main>
  ),
})
