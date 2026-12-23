{
  let theme
  try {
    theme = localStorage.getItem("theme")
  } catch {
    /* Storage may be disabled. */
  }
  const resolved =
    theme === "light" || theme === "dark"
      ? theme
      : matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
  document.documentElement.classList.add(resolved)
  document.documentElement.style.colorScheme = resolved
}
