# Development

## First checkout

Install [pnpm](https://pnpm.io/installation). It reads `package.json` and switches to the pinned pnpm and Node.js versions by itself. Run everything from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the printed URL. Both Workers run locally, and analysis needs no secrets. Local requests can be inspected at `/cdn-cgi/local/explorer`.

## Sample reports

`pnpm dev:seed` starts the app with sample reports in a separate database, so your own reports are untouched. Use the floating **DEV** menu to see loading, empty and error states without a real failure.

> [!NOTE]
> **Reset demo history** replaces everything in the sample database. Sharing a sample report still uploads it to PrivateBin.

## Checks

| Command      | What it does                                                        |
| ------------ | ------------------------------------------------------------------- |
| `pnpm fmt`   | Formats every file                                                  |
| `pnpm check` | Format, types, lint, module boundaries and unused code              |
| `pnpm test`  | Unit tests, browser component tests and Worker tests with real WASM |
| `pnpm build` | Builds both Workers and does a dry run of the deployment            |

A commit hook formats and lints the files you staged. CI runs the last three commands on every push to `main` and every pull request.

## Testing

- **Test what someone can observe**, through a module's public entry point.
- **Extend before you add.** If a test already covers the behavior, add a case there.
- **Wait for a completion signal**, never for a fixed time. A test that needs a sleep to pass is wrong.
- **Make up filenames and links.** Never commit a real person's link.

## Turnstile

Turnstile is off by default. To try it, copy [.dev.vars.example](../apps/mediapeek/.dev.vars.example) to `apps/mediapeek/.dev.vars`, set `TURNSTILE_ENABLED` to `true` and add matching keys. Use a real widget that allows `localhost`: Cloudflare's published test keys always report `example.com`, and the Worker rejects a hostname that isn't its own. The file is ignored by Git.
