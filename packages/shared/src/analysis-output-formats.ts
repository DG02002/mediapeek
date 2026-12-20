export const outputIds = ["json", "text", "xml", "html"] as const
export type AnalysisOutputId = (typeof outputIds)[number]
export type AnalysisOutputResults = Partial<Record<AnalysisOutputId, string>>
export const outputRequests = ["object", "JSON", "json", "Text", "text", "XML", "xml", "HTML", "html"] as const
export type AnalysisOutputRequest = (typeof outputRequests)[number]
export interface AnalysisOutputChoice {
  id: AnalysisOutputId
  label: "JSON" | "Text" | "XML" | "HTML"
}

interface MediaInfoOutputTarget {
  options: { format?: string; full?: boolean }
}

const definitions = {
  json: { label: "JSON", format: "object", full: true },
  text: { label: "Text", format: "text", full: true },
  xml: { label: "XML", format: "XML", full: false },
  html: { label: "HTML", format: "HTML", full: false },
} as const

const aliases = {
  object: "json",
  JSON: "json",
  json: "json",
  Text: "text",
  text: "text",
  XML: "xml",
  xml: "xml",
  HTML: "html",
  html: "html",
} satisfies Record<AnalysisOutputRequest, AnalysisOutputId>

const canonicalize = (requests: ReadonlyArray<AnalysisOutputRequest>): ReadonlyArray<AnalysisOutputId> => [
  ...new Set(requests.map((request) => aliases[request])),
]
const choices = Object.freeze(outputIds.map((id) => Object.freeze({ id, label: definitions[id].label })))
export const analysisOutputFormats = Object.freeze({
  parse(input: unknown): ReadonlyArray<AnalysisOutputId> {
    if (input === undefined) return canonicalize(["JSON"])
    if (
      !Array.isArray(input) ||
      !input.length ||
      input.length > 5 ||
      !input.every((item): item is AnalysisOutputRequest => typeof item === "string" && Object.hasOwn(aliases, item))
    ) {
      throw new TypeError("Invalid output selection.")
    }
    return canonicalize(input)
  },
  choices(): ReadonlyArray<AnalysisOutputChoice> {
    return choices
  },
  configure(id: AnalysisOutputId, target: MediaInfoOutputTarget): string {
    const definition = definitions[id]
    target.options.format = definition.format
    target.options.full = definition.full
    return id === "json" ? "object" : definition.label
  },
})
