function vibrate(pattern: number | Array<number>) {
  if ("vibrate" in navigator) navigator.vibrate(pattern)
}
export const triggerSuccess = () => vibrate(50)
export const triggerCreativeSuccess = () => vibrate([50, 75, 50])
export const triggerError = () => vibrate([50, 100, 50])
