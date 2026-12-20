import {
  isStreamEvent,
  ANALYZE_PROGRESS_STREAM_CONTENT_TYPE,
} from "@mediapeek/shared/analyze-progress"
import type {
  AnalyzeStreamEvent,
  AnalyzeStreamErrorEvent,
  AnalyzeStreamProgressEvent,
  AnalyzeStreamSuccessEvent,
} from "@mediapeek/shared/analyze-progress"
import { readLines } from "@mediapeek/shared/contracts/stream"

type AnalyzeStreamTerminalEvent =
  | AnalyzeStreamErrorEvent
  | AnalyzeStreamSuccessEvent

const parseAnalyzeStreamEvent = (line: string): AnalyzeStreamEvent | null => {
  let parsedJson: unknown

  try {
    parsedJson = JSON.parse(line)
  } catch {
    throw new Error("The analysis response stream contains invalid JSON.")
  }

  if (isStreamEvent(parsedJson)) {
    return parsedJson
  }
  if (
    parsedJson &&
    typeof parsedJson === "object" &&
    "type" in parsedJson &&
    parsedJson.type === "progress"
  ) {
    return null
  }
  throw new Error("The analysis response stream contains an invalid event.")
}
export function isAnalyzeProgressStreamResponse(response: Response): boolean {
  return (
    response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ===
    ANALYZE_PROGRESS_STREAM_CONTENT_TYPE
  )
}

export async function readAnalyzeStreamResponse(
  response: Response,
  onProgress: (event: AnalyzeStreamProgressEvent) => void
): Promise<AnalyzeStreamTerminalEvent> {
  const reader = response.body?.getReader()

  if (!reader) {
    throw new Error("The analysis response stream has no readable body.")
  }

  let terminalEvent: AnalyzeStreamTerminalEvent | undefined

  const processLine = (line: string) => {
    const normalizedLine = line.trim()

    if (!normalizedLine) {
      return
    }

    const event = parseAnalyzeStreamEvent(normalizedLine)

    if (!event) {
      return
    }

    if (terminalEvent) {
      throw new Error("The analysis response stream contains multiple results.")
    }

    if (event.type === "progress") {
      onProgress(event)

      return
    }

    terminalEvent = event
  }

  await readLines(reader, processLine)
  if (!terminalEvent) {
    throw new Error(
      "The analysis response stream ended before a result arrived."
    )
  }
  return terminalEvent
}
