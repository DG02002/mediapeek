const viewIds = ["json", "text"] as const
export const outputIds = [...viewIds, "normalText", "normalJson"] as const
export type AnalysisOutputId = (typeof outputIds)[number]
export type AnalysisOutputResults = Partial<Record<AnalysisOutputId, string>>
export const outputRequests = ["object", "JSON", "json", "Text", "text", "normalText", "normalJson"] as const
export type AnalysisOutputRequest = (typeof outputRequests)[number]
export interface AnalysisOutputChoice {
  id: (typeof viewIds)[number]
  label: "JSON" | "Text"
}

interface MediaInfoOutputTarget {
  options: { format?: string; full?: boolean }
}

const definitions = {
  json: { label: "JSON", format: "object", full: true },
  normalJson: { label: "JSON", format: "object", full: false },
  normalText: { label: "Text", format: "text", full: false },
  text: { label: "Text", format: "text", full: true },
} as const

const aliases = {
  normalJson: "normalJson",
  normalText: "normalText",
  object: "json",
  JSON: "json",
  json: "json",
  Text: "text",
  text: "text",
} satisfies Record<AnalysisOutputRequest, AnalysisOutputId>

const canonicalize = (requests: ReadonlyArray<AnalysisOutputRequest>): ReadonlyArray<AnalysisOutputId> => [
  ...new Set(requests.map((request) => aliases[request])),
]
const choices = Object.freeze(viewIds.map((id) => Object.freeze({ id, label: definitions[id].label })))
export const analysisOutputFormats = Object.freeze({
  parse(input: unknown): ReadonlyArray<AnalysisOutputId> {
    if (input === undefined) return canonicalize(["JSON"])
    if (
      !Array.isArray(input) ||
      !input.length ||
      input.length > outputRequests.length ||
      !input.every((item): item is AnalysisOutputRequest => typeof item === "string" && Object.hasOwn(aliases, item))
    ) {
      throw new TypeError("Invalid output selection.")
    }
    return canonicalize(input)
  },
  choices(): ReadonlyArray<AnalysisOutputChoice> {
    return choices
  },
  isFull(id: AnalysisOutputId) {
    return definitions[id].full
  },
  configure(id: AnalysisOutputId, target: MediaInfoOutputTarget): string {
    const definition = definitions[id]
    target.options.format = definition.format
    target.options.full = definition.full
    return definition.format === "object" ? "object" : definition.label
  },
})
