# MediaPeek

Paste a public media URL to inspect the container, codecs, audio, subtitles and
other metadata. MediaPeek queues URLs one at a time. Save a Media Report to
reopen it later or compare two saved JSON or text outputs line by line.

The browser keeps saved reports in IndexedDB on the current device. Clearing
site data deletes them. Export a PNG or copy the output to keep a separate copy.
Sharing encrypts the chosen output in the browser and uploads it to
[PrivateBin](https://privatebin.net) with a one-week expiry. Anyone with the
complete link can read the shared output.

## Local development

Use Node.js 26.15.1 and pnpm 12.30.1. From the workspace root run

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by the Cloudflare `cf` CLI. The web app's Vite plugin
runs both Workers locally. Check `/healthz` for the web release identity and
rate limiter binding. Inspect local requests at `/cdn-cgi/local/explorer`.

Default analysis needs no secrets. To exercise Turnstile locally, copy
[the web example](apps/mediapeek/.dev.vars.example) to
`apps/mediapeek/.dev.vars` and set the enabled flag and matching keys.
Never commit local values.

### Explore the app with sample reports

Run `pnpm dev:seed` or `pnpm dev seed` and open `/app`. The sample queue
holds one analysis open. Cancel it to advance the queue and run retries.
Retry the rate-limited item to open an offline verification prompt. Dismiss
the prompt to see the authorization error. Open `/app/compare` for a pair
of UHD reports.

Use **Preview state** to inspect loading, empty and error states or compare
identical reports and missing formats. For text scenarios, open **Options**
and switch on **View as Text**. The preview examples leave saved reports
unchanged. The page error example deliberately triggers the route boundary.

Seed mode stores reports in `mediapeek-dev-seed`. **Reset demo reports and
queue** replaces every report in that database, including ones saved while
testing. Normal `pnpm dev` uses `mediapeek` and leaves these examples out.
Sharing still sends an encrypted report to PrivateBin.

To regenerate the fixtures, run `node scripts/generate-dev-fixtures.ts <url1> <url2> ...`
from the root. Supply public byte-range URLs or local `file:` URLs in order.
Each argument replaces its corresponding fixture. Keep signed links private.

1. Dolby Vision and Atmos MKV
2. Alternate UHD MKV with mono FLAC
3. HDR10+ and DTS-HD MKV
4. Multitrack MKV for the simulated TAR entry
5. Dolby Vision streaming MP4
6. Widescreen MP4
7. Stereo 24-bit 96 kHz FLAC

The generator runs the pinned MediaInfo parser for JSON, text, XML and HTML.
It reads up to 16 MiB per sample, so later tracks may be incomplete. It
replaces source titles and chapter labels. Review the output for identifying
metadata before committing. Archive warnings and queue failures are simulated.
The audio example deliberately stores empty text to test offline viewing.

## How analysis works

The two Workers target Cloudflare's Free plan.

1. **mediapeek** serves the TanStack Router SPA (React 19, Base UI and coss UI) through Static
   Assets. The web Worker handles `GET /healthz` and `POST /resource/analyze`.
   It validates the request, enforces the native rate limit and optionally
   verifies Turnstile. Send a JSON body such as
   `{"url":"https://example.org/video.mp4","format":["json","text"]}`.
2. **mediapeek-analyzer** is private. Its `analyzeStream` RPC method returns
   newline-delimited progress and a terminal result. The web Worker forwards
   the stream or returns a single JSON response. The analyzer checks outbound
   targets and redirects, then reads headers and opening bytes in one ranged GET into
   MediaInfo. A source that ignores ranges can yield only a partial report.
   Each isolate reuses one parser. Additional requests wait in arrival
   order. The 25-second analysis timeout includes that wait. Failed or canceled
   parsers are closed before reuse can occur.
   There is no application database or account system.

## Verification

- `pnpm check` runs formatting, typed Oxlint with
  `@cloudflare/oxlint-config`, dependency-cruiser and both Knip modes. Run `pnpm typecheck` for a standalone `tsrs --fast` pass.
  Import deep modules through files at their root. Run `pnpm lint:boundaries`
  to check cross-module imports.
- `pnpm test` runs Node, jsdom and workerd projects in parallel. Fast-check
  generates input cases. Breadth-first tests exhaust bounded queue, cache and
  stream states. Workerd exercises the vendored WASM and cancellation.
- `pnpm build` builds both Workers and runs prebuilt deployment dry runs.
- After building, run `python3 scripts/check-budgets.py` to check raw bundle sizes. The client budget includes every lazy chunk.
  Keep the vendored MediaInfo JavaScript, WASM and declarations in sync
  when upgrading. The factory accepts the precompiled Worker WASM module.

## Releases

CI verifies stable `vX.Y.Z` tags against the history of `main`. The production
environment supplies `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.
The release job promotes the checked artifacts in analyzer-first order and
checks the web health response against the tag and commit. A failed health
check triggers restoration of the previous web and analyzer traffic splits.

## Acknowledgments

MediaPeek uses [mediainfo.js](https://github.com/buzz/mediainfo.js) 0.3.9,
the WebAssembly port of [MediaInfoLib](https://mediaarea.net/en/MediaInfo/License)
26.10. The [licenses page](https://mediapeek.plnk.workers.dev/licenses)
links to the project and engine licenses. MediaPeek is distributed under
[GPL version 3](LICENSE).

### Client font

The app uses Inter Latin at weights 400 through 700. The [font license](apps/mediapeek/public/inter-license.txt)
ships with the site. To regenerate the font from the unpacked `@fontsource-variable/inter@5.3.0`
package, run FontTools 4.60.2 with Brotli support from the workspace root.

```sh
fonttools varLib.instancer "$INTER_PACKAGE/files/inter-latin-wght-normal.woff2" wght=400:700 -o /tmp/inter-latin.woff2
python3 scripts/subset-font.py /tmp/inter-latin.woff2
```

The generator prints both font faces for comparison with the top of `app.css`. Keep the ranges disjoint. The preloaded core covers printable ASCII, Latin letters, combining marks and common interface punctuation to preserve shaping in mixed filenames. The extended face keeps the remaining Latin coverage for report data and filenames.
