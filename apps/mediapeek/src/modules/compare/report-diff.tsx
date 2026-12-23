import type { FileDiffMetadata } from "@pierre/diffs"
import { FileDiff, MultiFileDiff, Virtualizer } from "@pierre/diffs/react"
import { useEffect, useMemo, useState } from "react"

import { useTheme } from "~/components/theme-provider"

import type { DiffSettings } from "./diff-settings"
import type { ReportFiles } from "./parse-report-diff"

function isLarge(text: string) {
  if (text.length >= 64 * 1024) return true
  let lines = 1
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) {
    if (++lines >= 500) return true
  }
  return false
}

type Result = ReportFiles & { diff?: FileDiffMetadata | null }

export default function ReportDiff({ oldFile, newFile, settings }: ReportFiles & { settings?: DiffSettings }) {
  const { theme } = useTheme()
  const options = useMemo(
    () => ({
      ...settings,
      themeType: theme,
      disableFileHeader: true,
      parseDiffOptions: { context: 0 },
      collapsedContextThreshold: 0,
      hunkSeparators: "simple" as const,
    }),
    [settings, theme]
  )
  const large = useMemo(() => isLarge(oldFile.contents) || isLarge(newFile.contents), [oldFile, newFile])
  const [result, setResult] = useState<Result>()
  if (!large && (result?.oldFile !== oldFile || result.newFile !== newFile)) {
    setResult({ oldFile, newFile })
  }
  useEffect(() => {
    if (!large) return
    let worker: Worker | undefined
    let active = true
    const request = new Promise<FileDiffMetadata>((resolve, reject) => {
      worker = new Worker(new URL("./report-diff-worker.ts", import.meta.url), { type: "module" })
      worker.onmessage = ({ data }: MessageEvent<FileDiffMetadata>) => resolve(data)
      worker.onerror = worker.onmessageerror = () => reject(new Error("Comparison worker failed"))
      worker.postMessage({ oldFile, newFile })
    })
    const finish = (diff: FileDiffMetadata | null) => {
      worker?.terminate()
      if (active) setResult({ oldFile, newFile, diff })
    }
    void request.then(finish, () => finish(null))
    return () => {
      active = false
      worker?.terminate()
    }
  }, [oldFile, newFile, large])

  if (!result) return null
  if (result.diff === undefined) {
    return <MultiFileDiff oldFile={result.oldFile} newFile={result.newFile} options={options} />
  }
  return (
    <Virtualizer className="comparison-viewport overflow-auto">
      {result.diff ? (
        <FileDiff fileDiff={result.diff} options={options} />
      ) : (
        <MultiFileDiff oldFile={result.oldFile} newFile={result.newFile} options={options} />
      )}
    </Virtualizer>
  )
}
