# Architecture

MediaPeek keeps reports in the visitor's browser and media work in a private Worker. The public Worker only checks requests and passes the analyzer's stream along. It never stores a report. The analyzer has no public URL.

```mermaid
sequenceDiagram
  participant B as Browser
  box rgba(246, 130, 31, 0.15) Cloudflare
    participant W as Web Worker
    participant A as Analyzer
  end
  participant M as Media server

  B->>W: Media URL
  W->>W: Check request and rate limit
  W->>A: Private RPC
  loop Until MediaInfo has enough
    A->>M: Range request
    M-->>A: Part of the file
  end
  A-->>W: Progress, then the report
  W-->>B: Same stream, passed along
  B->>B: Save report in IndexedDB
```

## Life of an analysis

1. The browser analyzes one queued URL at a time and asks for JSON first. Other formats are generated when someone opens them.
2. The analyzer checks that the target is a public address, and checks again on every redirect.
3. One range request returns both the headers and the opening bytes. The real filename is sent to the browser as soon as it is known.
4. MediaInfo asks for more bytes as it needs them. Reads grow while it moves forward through a file, so slow servers need fewer requests.
5. Progress and one final result come back as newline-delimited JSON. A request without the streaming `Accept` header gets a single JSON response.

<details>
<summary>Call the endpoint directly</summary>

```sh
curl https://mediapeek.dg02002.workers.dev/resource/analyze \
  --json '{"url":"https://download.blender.org/durian/trailer/sintel_trailer-720p.mp4","format":["json","text"]}'
```

</details>

## Bounded work

- **Bytes and time are always bounded.** MediaInfo can walk a whole file to refine an average. The analyzer ends that walk early and keeps what MediaInfo already found, because a nearly complete report is better than a timeout.
- **One parser per isolate.** Loading the WASM is expensive, so each isolate reuses one instance and other requests wait their turn. The wait counts toward the analysis timeout. A cancelled or failed instance is closed, never reused.
- **Some servers ignore range requests.** The analyzer then reads a small opening part and the report carries a warning.
- **Media requests skip Cloudflare's cache.** On the first request for a cacheable URL such as `.mkv`, the cache drops the `Range` header and asks for the whole file. Local development has no such cache, so this shows up only in production.
- **Archive sizes can be estimates.** If the size of the inner file can't be verified, the report says so instead of showing a wrong bitrate.
- **A missing rate limiter stops analysis.** In production the Worker refuses requests, and `/healthz` fails, rather than running without a limit.

## Recovery

Closing a tab must not lose or repeat work. The [report job](../apps/mediapeek/src/modules/analysis/report-job.ts) enforces it:

- A Web Lock lets only one tab run a given analysis.
- Reopening a recent unfinished report restarts it once. Older attempts, second attempts and browsers without Web Locks wait for the visitor to resume.
- A failed analysis never restarts by itself.
- Analyzing again keeps the old report until the new one succeeds.

## Vendored files

- **MediaInfo.** The JavaScript, WASM and type files in `apps/mediapeek-analyzer/src/mediainfo/lib` come from one patched build. Upgrade them together.
- **Fonts.** `app.css` splits Inter into a preloaded core and an extended subset. Their `unicode-range` values must not overlap.

See the [development guide](development.md) for setup and checks, and the [release runbook](release.md) for deployment.
