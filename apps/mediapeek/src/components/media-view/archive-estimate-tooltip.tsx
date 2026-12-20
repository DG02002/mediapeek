export function ArchiveEstimateTooltip({ warning }: { warning?: string }) {
  return warning ? (
    <span className="group relative">
      <button type="button" aria-label={warning} className="size-5 rounded-full border text-xs">
        i
      </button>
      <span
        role="tooltip"
        className="absolute bottom-full left-0 z-10 hidden w-52 rounded-lg border bg-background p-3 text-sm raised group-focus-within:block group-hover:block"
      >
        {warning}
      </span>
    </span>
  ) : null
}
