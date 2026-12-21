import {
  ANALYZE_WARNING_ARCHIVE_ENTRY_TRUNCATED,
  ANALYZE_WARNING_FORMAT_GENERATION_FAILED,
  ANALYZE_WARNING_SOURCE_SIZE_UNKNOWN,
  ANALYZE_WARNING_RANGE_UNSUPPORTED,
} from "@mediapeek/shared/analyze-contract"
import type { AnalyzeWarningCode } from "@mediapeek/shared/analyze-contract"

import { Alert, AlertTitle, AlertDescription } from "~/components/ui/alert"

const ANALYSIS_WARNING_COPY = {
  [ANALYZE_WARNING_RANGE_UNSUPPORTED]:
    "The source ignored byte ranges. MediaPeek inspected up to the first 4 MiB of the file.",
  [ANALYZE_WARNING_SOURCE_SIZE_UNKNOWN]:
    "The source did not report its total size, so MediaPeek may not be able to inspect the full file.",
  [ANALYZE_WARNING_ARCHIVE_ENTRY_TRUNCATED]:
    "This archive entry was larger than the portion fetched, so analysis covered only its first portion.",
  [ANALYZE_WARNING_FORMAT_GENERATION_FAILED]:
    "One or more requested output formats failed to generate. Their displayed error placeholders are not metadata.",
} satisfies Record<AnalyzeWarningCode, string>

export function AnalysisWarningBanner({ warnings }: { warnings?: ReadonlyArray<AnalyzeWarningCode> }) {
  const messages =
    warnings?.map((warning, index) => ({
      id: `${warning}-${String(index)}`,
      message: ANALYSIS_WARNING_COPY[warning],
    })) ?? []
  if (messages.length === 0) return null
  return (
    <Alert variant="warning">
      <AlertTitle>Analysis warning</AlertTitle>
      <AlertDescription>
        {" "}
        {messages.map(({ id, message }) => (
          <p key={id}>{message}</p>
        ))}
      </AlertDescription>
    </Alert>
  )
}
