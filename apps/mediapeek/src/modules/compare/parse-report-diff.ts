import { parseDiffFromFile } from "@pierre/diffs"
import type { FileContents } from "@pierre/diffs"

export interface ReportFiles {
  oldFile: FileContents
  newFile: FileContents
}

export function parseReportDiff({ oldFile, newFile }: ReportFiles) {
  return parseDiffFromFile(oldFile, newFile, { context: 0, preferredDiffLib: "@pierre/patches" })
}
