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
      "MediaPeek could only read the beginning of the media file inside the archive. Details stored near the end may be missing."
  }
  return (
    <Alert variant="warning">
      <Icon icon={Alert02Icon} />
      <AlertTitle>
        {limited || archive ? "Partial metadata" : unknown ? "File size unavailable" : "Some formats are unavailable"}
      </AlertTitle>
      <AlertDescription>
        {summary && <p>{summary}</p>}
        {unknown && <p>The server didn’t tell MediaPeek how large the file is.</p>}
        {missing && (
          <p>MediaPeek couldn’t generate every format. Affected formats show an error in place of metadata.</p>
        )}
      </AlertDescription>
    </Alert>
  )
}
