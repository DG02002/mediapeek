export const CLIPBOARD_ACCESS_BLOCKED_MESSAGE =
  "Clipboard access was blocked. Try again."

export async function safeClipboardWrite(
  content: string | Promise<string>,
  onSuccess: () => void,
  onError: (cause: Error) => void
) {
  try {
    const clipboard = "clipboard" in navigator ? navigator.clipboard : undefined
    if (
      typeof content !== "string" &&
      typeof ClipboardItem !== "undefined" &&
      typeof clipboard?.write === "function"
    ) {
      // Safari requires write() during the click, before lazy output generation completes.
      const blob = content.then(
        (text) => new Blob([text], { type: "text/plain" })
      )
      await clipboard.write([new ClipboardItem({ "text/plain": blob })])
    } else {
      const text = await content
      if (typeof clipboard?.writeText !== "function") {
        throw new Error(CLIPBOARD_ACCESS_BLOCKED_MESSAGE)
      }
      await clipboard.writeText(text)
    }
  } catch (error) {
    onError(
      error instanceof Error
        ? error
        : new Error(CLIPBOARD_ACCESS_BLOCKED_MESSAGE, { cause: error })
    )
    return
  }
  onSuccess()
}
