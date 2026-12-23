# MediaPeek

Keep public URL analysis account-free. Media Reports belong in IndexedDB.
Only a visitor's export or share action should send report data elsewhere.
The browser processes one queued URL at a time. Compare the selected JSON or
text output line by line. Preserve every requested format, including empty text.

## Commands

Use Node 26.15.1 and pnpm 12.30.1. Run from the workspace root.

- Install with `pnpm install --frozen-lockfile`.
- Start both Workers with `pnpm dev`. Use the printed local origin.
- Run `pnpm fmt` after changes. Run `pnpm check`, `pnpm test` and `pnpm build` before handoff.
- Check deep-module imports with `pnpm lint:boundaries`. Import only root entry points across modules.

## Review traps

- Default to zero comments; only allow comments for non-obvious invariants or intentional error discards.
- CI owns production. Never run a live deployment or a remote mutation from a development shell.
- Never commit secrets, local environment files, plans, scratch files or PR screenshots.
- Keep Turnstile opt-in. Missing production rate limiting must fail closed.
- Keep static headers and API headers aligned. The SPA fallback must never intercept the API.
- Validate each outbound redirect. Bound bytes and time on probes, archive reads, range requests and fallback bodies.
- Propagate cancellation through RPC. A cancelled or failed WASM instance must never reenter the pool.
- Do not configure analyzer CPU limits on the Free plan.
- Treat React StrictMode cleanup as reversible. Check retry, removal, reopening and late progress events.
- Test observable behavior through public entry points. Await completion signals without sleeps or polling.
- Keep generated UI primitives, route trees and cn tables untouched by hand. Compose UI in feature code.
  The one exception is icons: coss primitives use Hugeicons through `components/ui/icon.tsx`, never Lucide.
  Reapply that swap after adding or updating a primitive.
- Keep references under `.repos/` read-only. Never import them.
- Use browser verification only with explicit permission and an isolated profile.
- Stop only processes you started and tracked. Never kill processes by pattern.
- Use `gh` for GitHub issues. Open a pull request only when explicitly requested.
