import { useMediaQuery } from "@base-ui/react/unstable-use-media-query"
import { ArrowLeft01Icon, FileNotFoundIcon, AlertCircleIcon } from "@hugeicons/core-free-icons"
import { createRootRoute, Link, HeadContent, Outlet, useLocation } from "@tanstack/react-router"

import { Footer } from "~/components/footer"
import { Brand } from "~/components/header"
import { RouteAnnouncer } from "~/components/route-announcer"
import { ThemeProvider } from "~/components/theme-provider"
import { Button, buttonVariants } from "~/components/ui/button"
import { Empty, EmptyMedia, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent } from "~/components/ui/empty"
import { Icon } from "~/components/ui/icon"
import { ToastProvider } from "~/components/ui/toast"
import { TooltipProvider } from "~/components/ui/tooltip"

function PageMessage({ failed = false, error }: { failed?: boolean; error?: unknown }) {
  const moduleFailed =
    error instanceof Error &&
    /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|loading chunk .+ failed/i.test(
      error.message
    )
  const path = window.location.pathname
  const homeFailed = failed && path === "/"
  const backLabel = (
    <>
      <Icon icon={ArrowLeft01Icon} />
      Back
    </>
  )
  const returnHome = path === "/app" || path === "/app/"
  const page = path.startsWith("/app/item/")
    ? "the file details"
    : path === "/app/compare"
      ? "the comparison"
      : returnHome
        ? "your history"
        : path === "/"
          ? "the home page"
          : "the requested page"
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="/"
        className="flex h-16 items-center gap-2 self-center rounded-lg no-underline hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring sm:gap-3"
      >
        <Brand />
      </a>
      <main className="grid flex-1 place-items-center py-6" role={failed ? "alert" : undefined}>
        <Empty className="w-full">
          <EmptyHeader className="w-full max-w-md">
            <EmptyMedia variant="icon">
              <Icon icon={failed ? AlertCircleIcon : FileNotFoundIcon} />
            </EmptyMedia>
            <EmptyTitle>
              <h1>{failed ? `Couldn’t open ${page}` : "Page not found"}</h1>
            </EmptyTitle>
            <EmptyDescription>
              {homeFailed
                ? "Refresh the page to try again."
                : moduleFailed
                  ? "Part of MediaPeek didn’t load. Reload to try again."
                  : failed
                    ? returnHome
                      ? "Return home and open the app again. Clearing site data will erase your history."
                      : "Open MediaPeek to revisit a recent file or analyze a media URL."
                    : "Check the address or open MediaPeek to analyze a media URL."}
            </EmptyDescription>
          </EmptyHeader>
          {import.meta.env.DEV && error instanceof Error && (
            <p className="max-w-md break-all font-mono text-xs text-muted-foreground">DEV · {error.message}</p>
          )}
          <EmptyContent>
            <div className="flex flex-wrap justify-center gap-2">
              {homeFailed || moduleFailed ? (
                <Button onClick={() => window.location.reload()}>{homeFailed ? "Refresh" : "Reload"}</Button>
              ) : failed ? (
                <a className={buttonVariants()} href={returnHome ? "/" : "/app"}>
                  {returnHome ? backLabel : "Open app"}
                </a>
              ) : (
                <>
                  <Link className={buttonVariants({ variant: "outline" })} to="/">
                    {backLabel}
                  </Link>
                  <Link className={buttonVariants()} to="/app">
                    Open app
                  </Link>
                </>
              )}
            </div>
          </EmptyContent>
        </Empty>
      </main>
      <Footer copyrightOnly />
      <title>{failed ? "Page error - MediaPeek" : "404 - MediaPeek"}</title>
    </div>
  )
}
function App() {
  const desktop = useMediaQuery("(min-width: 48rem)", {})
  const previewError = useLocation({
    select: ({ pathname, searchStr }) =>
      import.meta.env.DEV &&
      import.meta.env.VITE_DEV_SEED === "1" &&
      pathname === "/app" &&
      new URLSearchParams(searchStr).get("demo") === "page-error",
  })
  return (
    <ThemeProvider>
      <HeadContent />
      <TooltipProvider>
        <ToastProvider position={desktop ? "top-center" : "bottom-right"}>
          {previewError ? (
            <>
              <PageMessage failed />
              <div className="fixed right-4 bottom-20">
                <a href="/app" className={buttonVariants({ variant: "outline", size: "sm" })}>
                  DEV · Exit page error preview
                </a>
              </div>
            </>
          ) : (
            <Outlet />
          )}
        </ToastProvider>
      </TooltipProvider>
      <RouteAnnouncer />
    </ThemeProvider>
  )
}
export const Route = createRootRoute({
  component: App,
  notFoundComponent: () => <PageMessage />,
  errorComponent: ({ error }) => (
    <ThemeProvider>
      <TooltipProvider>
        <PageMessage failed error={error} />
      </TooltipProvider>
    </ThemeProvider>
  ),
})
