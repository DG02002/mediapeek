export function DemoSharing() {
  return (
    <section aria-labelledby="sharing-title" className="px-5 text-center sm:px-10">
      <div className="quiet-background mx-auto max-w-4xl">
        <img src="/badges/privatebin.svg" alt="" width="64" height="64" className="mx-auto" />
        <h2 id="sharing-title" className="mt-5 text-4xl font-medium tracking-tighter text-balance sm:text-6xl">
          Share a report with PrivateBin.
        </h2>
        <p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-lg text-balance">
          Choose <strong className="text-foreground font-medium">Share</strong> in the report menu, then select JSON or
          text. Your browser encrypts the report before sending it to PrivateBin.
        </p>
      </div>
    </section>
  )
}
