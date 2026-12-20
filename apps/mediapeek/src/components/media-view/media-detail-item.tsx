import type { ReactNode } from "react"

import type { VideoTrackReport } from "~/modules/reports/media-report"

type Detail = [label: string, ...values: Array<ReactNode>]
export function Details({ rows, className }: { rows: Array<Detail>; className: string }) {
  const fields = rows
    .map(([label, ...values]) => ({ label, values: values.filter(Boolean) }))
    .filter((field) => field.values.length)
  if (!fields.length) return null
  return (
    <dl className={className}>
      {fields.map(({ label, values }) => (
        <div key={label} className={label === "Unique ID" ? "col-span-full font-mono" : undefined}>
          <dt className="text-muted-foreground mb-1 text-xs tracking-wider uppercase">{label}</dt>
          <dd className="text-foreground/85 text-sm font-semibold break-all">{values[0]}</dd>
          {values.slice(1).map((value) => (
            <dd key={String(value)} className="text-muted-foreground text-xs break-all">
              {value}
            </dd>
          ))}
        </div>
      ))}
    </dl>
  )
}
export function profile(track: Pick<VideoTrackReport, "formatProfile" | "formatLevel" | "formatTier">) {
  const { formatProfile, formatLevel, formatTier } = track
  return [formatProfile, formatLevel && "@L" + formatLevel, formatTier && "@" + formatTier].join("")
}
