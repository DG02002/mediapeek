import { Link } from "@tanstack/react-router"

import { Footer } from "~/components/footer"
import { Header } from "~/components/header"

function paragraph(text: string) {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\)|`[^`]+`)/)
  return (
    <p key={text}>
      {parts.map((part) => {
        if (part.startsWith("`")) return <code key={part}>{part.slice(1, -1)}</code>
        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part)
        if (!link) return part
        const [, label, url] = link
        return url.startsWith("/") ? (
          <Link key={part} to={url}>
            {label}
          </Link>
        ) : (
          <a key={part} href={url} target="_blank" rel="noreferrer">
            {label}
          </a>
        )
      })}
    </p>
  )
}
export function policy(
  title: string,
  description: string,
  content: string,
  sections: Array<[string, ...Array<string>]>,
  showReviewStatus = true
) {
  return {
    head: () => ({ meta: [{ title: title + " - MediaPeek" }, { name: "description", content }] }),
    component: () => (
      <div className="flex min-h-screen flex-col font-sans">
        <Header />
        <main className="w-full flex-1 px-6 py-12 md:px-8 lg:px-10 xl:px-14">
          <header className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 text-center">
            <time dateTime="2026-10-18" className="text-muted-foreground text-sm">
              Updated October 18, 2026
            </time>
            {showReviewStatus && (
              <span className="bg-muted text-muted-foreground rounded-full px-3 py-1 text-xs font-medium">
                Draft for product and legal review
              </span>
            )}
            <h1 className="py-4 text-4xl font-normal text-balance md:py-6 md:text-6xl">{title}</h1>
            <p className="text-muted-foreground max-w-xl text-base leading-7">{description}</p>
          </header>
          <article className="mx-auto mt-12 w-full max-w-2xl space-y-10 text-base leading-7 [&_a]:underline [&_a]:underline-offset-4">
            {sections.map(([heading, ...paragraphs]) => (
              <section key={heading} className="space-y-4">
                <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">{heading}</h2>
                {paragraphs.map(paragraph)}
              </section>
            ))}
          </article>
        </main>
        <Footer />
      </div>
    ),
  }
}
