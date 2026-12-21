import { parseReportDiff } from "./parse-report-diff"
import type { ReportFiles } from "./parse-report-diff"

self.onmessage = ({ data }: MessageEvent<ReportFiles>) => {
  self.postMessage(parseReportDiff(data))
}
