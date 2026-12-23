import { ValidationFailureError } from "./error-utils"

type SourceProvider = "direct" | "google-drive" | "onedrive"
export type SourceResolution =
  | { status: "resolved"; provider: SourceProvider; targetUrl: string; htmlResponseMessage: string }
  | {
      status: "unsupported"
      provider: Exclude<SourceProvider, "direct">
      code: "folder_not_supported" | "provider_page_not_supported"
      message: string
    }
const GOOGLE_DRIVE_HOST = "drive.google.com"
const GOOGLE_DRIVE_DOWNLOAD_HOST = "drive.usercontent.google.com"
const ONEDRIVE_PAGE_HOSTS = new Set(["1drv.ms", "onedrive.live.com"])
const GOOGLE_DRIVE_RATE_LIMIT_MESSAGE =
  "Google Drive is limiting downloads of this file, usually because many people opened it. Try again in 24 hours, or use a different link."
const DIRECT_HTML_MESSAGE =
  "This link opens a web page, not a media file. On that page, copy the link to the file itself."
const getDriveFileId = (url: URL): string | null => {
  const pathMatch = /^\/file\/d\/([-a-zA-Z0-9_]+)(?:\/|$)/.exec(url.pathname)
  if (pathMatch?.[1]) return pathMatch[1]
  if (url.pathname === "/open" || url.pathname === "/uc") return url.searchParams.get("id")
  return null
}

const resolveGoogleDriveSource = (url: URL): SourceResolution => {
  if (url.pathname.startsWith("/drive/folders/")) {
    return {
      status: "unsupported",
      provider: "google-drive",
      code: "folder_not_supported",
      message: "This link opens a Google Drive folder. Open the folder, then copy the link to one public file.",
    }
  }
  const fileId = getDriveFileId(url)
  if (!fileId) {
    return {
      status: "unsupported",
      provider: "google-drive",
      code: "provider_page_not_supported",
      message: "This Google Drive link doesn’t open a file. In Google Drive, copy the link to one public file.",
    }
  }
  const target = new URL(`https://${GOOGLE_DRIVE_DOWNLOAD_HOST}/download`)
  target.searchParams.set("id", fileId)
  target.searchParams.set("export", "download")
  target.searchParams.set("confirm", "t")
  const resourceKey = url.searchParams.get("resourcekey")
  if (resourceKey) {
    target.searchParams.set("resourcekey", resourceKey)
  }
  return {
    status: "resolved",
    provider: "google-drive",
    targetUrl: target.toString(),
    htmlResponseMessage: GOOGLE_DRIVE_RATE_LIMIT_MESSAGE,
  }
}

export const resolveSource = (sourceUrl: string): SourceResolution => {
  let url: URL
  try {
    url = new URL(sourceUrl)
  } catch (error) {
    throw new ValidationFailureError("This isn’t a valid link. Copy the full address, starting with https://.", error)
  }
  const hostname = url.hostname.toLowerCase()
  if (hostname === GOOGLE_DRIVE_DOWNLOAD_HOST) {
    return {
      status: "resolved",
      provider: "google-drive",
      targetUrl: url.toString(),
      htmlResponseMessage: GOOGLE_DRIVE_RATE_LIMIT_MESSAGE,
    }
  }
  if (hostname === GOOGLE_DRIVE_HOST) return resolveGoogleDriveSource(url)
  if (ONEDRIVE_PAGE_HOSTS.has(hostname)) {
    return {
      status: "unsupported",
      provider: "onedrive",
      code: "provider_page_not_supported",
      message: "MediaPeek can’t read OneDrive sharing links. Use a direct download link to the file.",
    }
  }
  return { status: "resolved", provider: "direct", targetUrl: url.toString(), htmlResponseMessage: DIRECT_HTML_MESSAGE }
}
