import { Alert02Icon } from "@hugeicons/core-free-icons"
import {
  ANALYZE_WARNING_ARCHIVE_ENTRY_TRUNCATED,
  ANALYZE_WARNING_FORMAT_GENERATION_FAILED,
  ANALYZE_WARNING_SOURCE_SIZE_UNKNOWN,
  ANALYZE_WARNING_RANGE_UNSUPPORTED,
} from "@mediapeek/shared/analyze-contract"
import type { AnalyzeWarningCode } from "@mediapeek/shared/analyze-contract"

import { Alert, AlertTitle, AlertDescription } from "~/components/ui/alert"
import { Icon } from "~/components/ui/icon"

export function AnalysisWarningBanner({ warnings }: { warnings?: ReadonlyArray<AnalyzeWarningCode> }) {
  if (!warnings?.length) return null
  const limited = warnings.includes(ANALYZE_WARNING_RANGE_UNSUPPORTED)
  const archive = warnings.includes(ANALYZE_WARNING_ARCHIVE_ENTRY_TRUNCATED)
  const unknown = warnings.includes(ANALYZE_WARNING_SOURCE_SIZE_UNKNOWN)
  const missing = warnings.includes(ANALYZE_WARNING_FORMAT_GENERATION_FAILED)
  let summary = ""
  if (limited) {
    summary = archive
      ? "The file’s server doesn’t support partial downloads, so MediaPeek read only the start of the archive (up to 4 MiB). Details stored later in the media file may be missing."
      : "The file’s server doesn’t support partial downloads, so MediaPeek read only the start of the file (up to 4 MiB). Details stored later in the file may be missing."
  } else if (archive) {
    summary =
      "This media file is inside an archive, so MediaPeek could read only its beginning. Details stored near the end may be missing."
  }
  return (
    <Alert variant="warning">
      <Icon icon={Alert02Icon} />
      <AlertTitle>
        {unknown && !limited && !archive && !missing ? "File size unknown" : "Some details may be missing"}
      </AlertTitle>
      <AlertDescription>
        {summary && <p>{summary}</p>}
        {unknown && (
          <p>The file’s server didn’t say how large the file is, so the size and bitrate shown here may be wrong.</p>
        )}
        {missing && (
          <p>
            MediaPeek couldn’t finish this report. This is a problem in MediaPeek, not in your link. To try again, open
            Options and choose Analyze again.
          </p>
        )}
      </AlertDescription>
    </Alert>
  )
}
