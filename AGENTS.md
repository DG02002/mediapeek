# MediaPeek

MediaPeek shows the technical details of a media file from its public URL. A static React app runs in the browser, a public Cloudflare Worker accepts requests, and a private Worker runs MediaInfo as WebAssembly.

You can think of MediaPeek as MediaInfo for links: paste a URL and read the report without downloading the whole file.

## What makes MediaPeek special?

It's important we maintain the things people like as we continue to iterate on the product. Here's a brief list of the things we can never compromise on.

### 1. No account

Anyone can paste a public URL and get a report. Never put a sign-in in front of analysis.

### 2. Reports belong to the visitor

Media Reports live in IndexedDB on the visitor's device. Only a visitor's copy, share or download should send report data elsewhere.

### 3. Only the bytes we need

We read parts of a file, never all of it. Bound bytes and time on probes, archive reads, range requests and fallback bodies. A nearly complete report beats a timeout.

### 4. Free to run

Both Workers fit Cloudflare's Free plan. Do not configure analyzer CPU limits, because the Free plan rejects them.

## A note from DG02002

I like ambitious ideas, simple systems, and software that feels obvious. Do not preserve complexity just because it already exists. Do not introduce machinery because it looks architecturally impressive. Understand the real constraint, then fight for the smallest model that makes the correct behavior unsurprising.

Channel both "measure twice, cut once" and "yagni". Fight scope creep. Try to honor the dev's intent in both a minimal and realistic fashion.

The rest of this document is meant to help you navigate the codebase and make changes effectively. Think of these instructions less as "hard rules", more as "good defaults". The developer's preferences should be able to override anything here.

## Terminology

- **you** = the agent reading this file. **we / us / maintainer** = DG02002. **visitor** = person using MediaPeek.
- **report** = the saved result of analyzing one URL. **output** = one format of a report, such as full JSON or text. **web Worker** = the public `mediapeek` Worker. **analyzer** = the private `mediapeek-analyzer` Worker.

## The three ways to hurt yourself

1. **Killing by pattern.** Never `pkill -f`, `pgrep | kill`, or `kill` a PID you found by matching a name or path. The developer often has a dev server running. Stop only a process you started and tracked.
2. **Touching production.** CI owns it. Never run a live deployment or a remote mutation from a development shell.
3. **Publishing private data.** This repository is public. Never commit secrets, PR screenshots, or a real person's links and filenames. Make them up in tests and fixtures.

## Hit every surface

The most common defect is a change that works on the path you tested and is missing everywhere else. Before calling any feature or fix done, walk this list:

- **Report states.** Queued, analyzing, done, failed, interrupted, and refreshed.
- **Reverse states.** Check retry, removal, reopening, a second tab, and late progress events.
- **Outputs.** Preserve every requested format, including empty text. Compare the selected JSON or text output line by line.
- **Entry points.** The report's Options menu, the menu in Recent, and Compare share actions. Fixing one is not fixing the feature.
- **Screens.** Phone and desktop, light and dark, Safari and Chrome, reduced motion.
- **Headers.** Keep `public/_headers` and the API headers in the web Worker aligned. The SPA fallback must never intercept the API.
- **Docs.** Check whether the change makes the user guide or the privacy page inaccurate. Follow [Documentation](#documentation).

## Dev servers and test data

See [development.md](docs/development.md) for setup and sample reports. Agent-specific rules:

- **Process lifecycle:** If the developer's dev server is already running, use it. Otherwise start `pnpm dev` from your own shell and use the printed origin.
- **Browser checks:** Use a browser only with explicit permission, in an isolated profile.

## Verifying

- Run `pnpm check`, `pnpm test`, and `pnpm build` before handoff. `pnpm fmt` fixes formatting.
- Iterate with `pnpm --filter <package> test --run <file>`.
- Follow [Testing](docs/development.md#testing) when you add or change a test.
- If you could not check something, such as a real phone, say so.

## Pull requests

- Commit, push, or open a pull request only when the developer explicitly asks. Small changes go straight to `main`.
- Titles say what changes for the visitor, in plain language: `Show a plain paste button where clipboard access isn't remembered`.
- Body: the problem in a sentence or two, then how you fixed it and what you checked. Screenshots are optional. Upload them to GitHub and never commit them.
- One request is one PR. Split only when asked.
- Use `gh` for GitHub issues.

## Documentation

Most code changes do not need a documentation change. Agents can read the code.

- [architecture.md](docs/architecture.md) is for decisions and their reasons, constraints that span components, and traps that are hard to discover from the source. Before adding a paragraph, ask what a maintainer would get wrong without it. If reading the code answers the question, leave it out.
- Do not document every feature, list constants or timeouts, or append change summaries. Anything that can drift will drift.
- When a documented decision changes, rewrite or remove the affected text. Do not append another account of the new behavior.
- [user-guide.md](docs/user-guide.md) helps visitors accomplish tasks, without implementation details.

## Plans and work artifacts

Do not commit implementation plans, research notes, or agent scratch files. `.plans/` is ignored for that reason.

## Where code lives

- `apps/mediapeek/src` - React app. `modules/` holds analysis, reports, compare, and share.
- `apps/mediapeek/worker` - public web Worker: validation, rate limit, Turnstile, and the response stream.
- `apps/mediapeek-analyzer` - private Worker: safe fetching, archives, and MediaInfo.
- `packages/shared` - contracts and parsing used by all three.

### Internal docs by area

Read the matching doc before changing code in that area.

| Area                                         | Read first                              |
| -------------------------------------------- | --------------------------------------- |
| Analysis, fetching, saved reports, MediaInfo | [architecture.md](docs/architecture.md) |
| Setup, seed data, tests, Turnstile           | [development.md](docs/development.md)   |
| CI, tags, deployment                         | [release.md](docs/release.md)           |

## Taste

- Submitted URLs are logged in full on purpose, and the privacy page says so.
- An error says whose problem it is (the link, the file's server, the visitor's browser, or MediaPeek), then what to do next. Give a real wait, such as one minute, never "in a moment".
- A running analysis has no Cancel button. Actions are named Copy, Share, Download PNG, and Copy media URL.
- Chrome suggests a link from the clipboard. Safari and Firefox get a plain paste button.
- Compose UI in feature code and leave `components/ui` as generated. The one exception is icons: after adding or updating a coss primitive, swap Lucide for Hugeicons through `components/ui/icon.tsx`.
- Default to no comment. Write one only for an invariant the code can't show or an intentional error discard.
- If a rule here fights the task in front of you, say so loudly and get a human sign-off before breaking it.
