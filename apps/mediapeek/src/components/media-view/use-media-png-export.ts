import { useRef, useState } from "react"
import { flushSync } from "react-dom"

import { exportMediaReportAsPng } from "./media-export"
import type { MediaPngExportTheme } from "./media-export"

export const useMediaPngExport = (filename: string) => {
  const [exportTheme, setTheme] = useState<MediaPngExportTheme | null>(null)
  const mediaReportExportRef = useRef<HTMLDivElement>(null)

  const handleExportPng = async (theme: MediaPngExportTheme) => {
    flushSync(() => setTheme(theme))
    try {
      const element = mediaReportExportRef.current

      if (!element) {
        throw new Error("The report is not ready to export.")
      }

      await exportMediaReportAsPng({ element, filename, theme })
    } finally {
      setTheme(null)
    }
  }

  return {
    handleExportPng,
    exportTheme,
    isExportingPng: !!exportTheme,
    mediaReportExportRef,
  }
}
