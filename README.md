# MediaPeek

![MediaPeek app icon](resources/app_icons/MediaPeek-Dark-IconComposer-iOS-Default-1024@1x.png)

[Open MediaPeek](https://mediapeek.dg02002.workers.dev/)

Paste a public media URL to inspect the container, codecs, audio, subtitles and
other metadata. MediaPeek analyzes URLs one at a time. Reports and failures are saved automatically in your browser.
Reopen them later or compare two saved JSON or text outputs line by line.
An unfinished request can restart once within five minutes when you reopen
Recent or its item page. Web Locks coordinate tabs, and BroadcastChannel
relays progress and storage changes. Older attempts and browsers without
Web Locks require a manual retry. Failed requests never restart on refresh.

The browser keeps saved reports in IndexedDB on the current device. Clearing
site data deletes them. Export a PNG or copy the output to keep a separate copy.
Sharing encrypts the chosen output in the browser and uploads it to
[PrivateBin](https://privatebin.net) with a one-week expiry. Anyone with the
complete link can read the shared output.

![MediaPeek Demo](resources/preview.png)

## Features

| Capability                   | What it gives you                                                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Range-based analysis**     | Reads only the parts of a remote file that MediaInfo needs instead of downloading the full asset first.                      |
| **Archive-aware inspection** | Opens supported media inside `.zip` and `.tar` archives and keeps both archive and inner filenames visible.                  |
| **Flexible sources**         | Accepts direct public HTTP and HTTPS media URLs. For shared folders, copy a direct link to a file.                           |
| **URL analysis**             | Analyze one public media URL at a time, with progress, retry, and cancellation on its report page.                           |
| **On-device reports**        | Saves reports in your browser so you can reopen or delete them. Reports leave the device only when you export or share them. |
| **Report comparison**        | Compares two saved reports as a git-style line diff of the JSON or Text output.                                              |
| **Multiple output formats**  | Exports metadata as JSON or text for inspection, sharing, or reuse.                                                          |
| **PNG export**               | Captures a report as a styled image in light or dark theme.                                                                  |
| **Secure result sharing**    | Shares reports through end-to-end encrypted PrivateBin links.                                                                |
| **Safer fetch pipeline**     | Blocks local and private network targets to reduce SSRF risk.                                                                |
| **Optional Turnstile**       | Cloudflare Turnstile gating is available for the analyze endpoint but is disabled by default.                                |

## Try It

> [!TIP]
> Direct links below can be pasted into MediaPeek as-is. Webpage links are useful sample sources, but they usually require opening the page first and copying a media file URL.

### Direct Media Links

Sintel Trailer

```text
https://media.w3.org/2010/05/sintel/trailer.mp4
```

ForBiggerBlazes Clip

```text
https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4
```

### Webpage Links

- [HEVC Videos](https://lf-tk-sg.ibytedtos.com/obj/tcs-client-sg/resources/video_demo_hevc.html)
- [MPEG-H Audio](https://mpegh.com/academy/testing-and-qa/)
- [Dolby AC-4 Online Delivery Kit](https://ott.dolby.com/OnDelKits/AC-4/Dolby_AC-4_Online_Delivery_Kit_1.5/help_files/topics/kit_wrapper_MP4_multiplexed_streams.html)
- [PeterPee Atmos](https://www.peterpee.com/demo)
- [Kodi Samples](https://kodi.wiki/view/Samples)
- [Netflix Open Content](https://opencontent.netflix.com/)
- [Jellyfin Test Videos](https://repo.jellyfin.org/test-videos/)
- [4K-8K Dolby Vision Samples by Salty01](https://drive.google.com/drive/folders/1yAq-jgsb8pYa92PnGZkxyEV0E3VVkhiC)
- [Surround Sound by Buzz*Buzz_Buzz*](https://drive.google.com/drive/folders/1JxmeedtAtgmoafXv9rroiDOS2vEX7N4b)
- [Dolby Vision, Atmos, DTS-X Demos](https://1drv.ms/f/c/999a020cf5718098/EobEBJqZ92ZFipImX5WugTUB7xX5r5ko-omYcTJQ9chLPA)

## Known Issues

- [x] **Archive bitrate accuracy**. Fixed in [d782473](https://github.com/DG02002/mediapeek/commit/d7824738b9f94b963b0370f7faa4733d771ce767). MediaPeek now corrects file size and bitrate for archive-backed media when the inner entry size can be verified from archive metadata. If the inner size cannot be verified reliably, the UI marks the result as archive-estimated and shows an info tooltip.

- [x] **MediaInfo seek reads over lazy HTTP range fetches**. Fixed in [5fa672a](https://github.com/DG02002/mediapeek/commit/5fa672aaab37b5a847183416b5e5083347387209) with a patch shared by `@cjee21` during discussion of a similar MediaInfo macOS build bug in [MediaInfoLib #2555](https://github.com/MediaArea/MediaInfoLib/issues/2555).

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

Run `pnpm dev:seed` or `pnpm dev seed` and open `/app`. Open **Preview state**
to simulate an active analysis or a failed request.
Retry the rate-limited item to open an offline verification prompt. Dismiss
the prompt to see the authorization error. Open `/app/compare` for a pair
of UHD reports.

Use the floating **Preview state** menu to inspect loading, empty and error states or compare
identical reports and missing formats. For text scenarios, open **Options**
and switch on **View as text**. The preview examples leave saved reports
unchanged. The page error example deliberately triggers the route boundary.

Seed mode stores reports in `mediapeek-dev-seed`. **Reset demo reports** replaces every report in that database, including ones saved while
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

The generator runs the pinned MediaInfo parser for JSON and text.
It reads up to 16 MiB per sample, so later tracks may be incomplete. It
replaces source titles and chapter labels. Review the output for identifying
metadata before committing. Archive warnings and analysis failures are simulated.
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

- `pnpm check` runs formatting, standalone type checking, typed Oxlint with
  `@cloudflare/oxlint-config`, dependency-cruiser and both Knip modes. Run `pnpm typecheck` for a standalone `tsrs --fast` pass.
  Import deep modules through files at their root. Run `pnpm lint:boundaries`
  to check cross-module imports.
- `node --expose-gc apps/mediapeek/scripts/benchmark-diff.ts` measures Pierre’s 5,000-line diffs after warmup.
  ArrayBuffer and heap deltas are medians of seven single-call samples. They do not measure peak memory.
- `pnpm test` runs Node, jsdom and workerd projects in parallel. Fast-check
  generates input cases. Breadth-first tests exhaust bounded analysis, cache and
  stream states. Workerd exercises the vendored WASM and cancellation.
- `pnpm build` builds both Workers and runs prebuilt deployment dry runs.
- After building, run `node scripts/check-budgets.ts` to check raw bundle sizes. The client budget includes every lazy chunk.
  Keep the vendored MediaInfo JavaScript, WASM and declarations in sync
  when upgrading. The factory accepts the precompiled Worker WASM module.

## Releases

Before the first release (`v0.1.0`), configure the GitHub `production` environment for the `dg02002` Cloudflare account.
CI verifies stable `vX.Y.Z` tags against the history of `main`. The production
environment supplies `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.
The release job promotes the checked artifacts in analyzer-first order and
checks the web health response against the tag and commit. A failed health
check restores each available traffic split. A newly created Worker has no previous deployment to restore and may remain live after a failed release.

## License

**MediaPeek** is released under the [GNU GPLv3](LICENSE).

### Acknowledgments

- **MediaInfo**: Copyright © 2002–2026 MediaArea.net SARL. Analysis is powered by [mediainfo.js](https://github.com/buzz/mediainfo.js), a WebAssembly port of [MediaInfoLib](https://github.com/MediaArea/MediaInfoLib). ([License](https://mediaarea.net/en/MediaInfo/License))

- **PrivateBin**: Enables secure sharing of results. ([License](https://github.com/PrivateBin/PrivateBin/blob/master/LICENSE.md))

- **Apple Services Badges**: Video badge assets, including SD, HD, 4K, HDR, HDR10+, Dolby, Immersive, and 3D, are sourced from [Apple TV](https://tv.apple.com/), while audio badge assets (Lossless, Hi-Res Lossless, Apple Digital Master, Spatial Audio, AAC) are sourced from [Apple Music](https://music.apple.com/). Special thanks to @SuperSaltyGamer for providing the Apple Music SVG badges. These designs were selected for their visual clarity and strong fit with MediaPeek's interface.

- **Cloudflare Workers**: Hosted on [Cloudflare Workers](https://workers.cloudflare.com/). MediaPeek benefits from their generous free tier.

### Client font

The app uses Inter Latin at weights 400 through 700. The [font license](apps/mediapeek/public/inter-license.txt)
ships with the site. Both WOFF2 subsets are committed. Keep the ranges in `app.css` disjoint. The preloaded core covers printable ASCII, Latin letters, combining marks and common interface punctuation to preserve shaping in mixed filenames. The extended face keeps the remaining Latin coverage for report data and filenames.
