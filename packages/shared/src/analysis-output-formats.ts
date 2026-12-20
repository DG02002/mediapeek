export const outputIds = ["json", "text", "xml", "html"] as const

export type AnalysisOutputId = (typeof outputIds)[number]

export type AnalysisOutputResults = Partial<Record<AnalysisOutputId, string>>

export const outputRequests = [
  "object",
  "JSON",
  "json",
  "Text",
  "text",
  "XML",
  "xml",
  "HTML",
  "html",
] as const

export type AnalysisOutputRequest = (typeof outputRequests)[number]

export interface AnalysisOutputChoice {
  id: AnalysisOutputId
  label: "JSON" | "Text" | "XML" | "HTML"
}

interface MediaInfoOutputTarget {
  options: {
    format?: string
    full?: boolean
  }
}

const definitions = {
  json: {
    aliases: ["object", "JSON", "json"],
    generationName: "object",
    label: "JSON",
    mediaInfo: { format: "object", full: true },
  },
  text: {
    aliases: ["Text", "text"],
    generationName: "Text",
    label: "Text",
    mediaInfo: { format: "text", full: true },
  },
  xml: {
    aliases: ["XML", "xml"],
    generationName: "XML",
    label: "XML",
    mediaInfo: { format: "XML", full: false },
  },
  html: {
    aliases: ["HTML", "html"],
    generationName: "HTML",
    label: "HTML",
    mediaInfo: { format: "HTML", full: false },
  },
} as const satisfies Record<
  AnalysisOutputId,
  {
    aliases: ReadonlyArray<AnalysisOutputRequest>
    generationName: string
    label: AnalysisOutputChoice["label"]
    mediaInfo: { format: string; full: boolean }
  }
>

const formatIds = ["json", "text", "xml", "html"] as const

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

const canonicalize = (
  requests: ReadonlyArray<AnalysisOutputRequest>
): ReadonlyArray<AnalysisOutputId> => [
  ...new Set(requests.map((request) => aliases[request])),
]

const choices = Object.freeze(
  formatIds.map((id) =>
    Object.freeze({
      id,
      label: definitions[id].label,
    })
  )
)

export const analysisOutputFormats = Object.freeze({
  parse(input: unknown): ReadonlyArray<AnalysisOutputId> {
    if (input === undefined) {
      return canonicalize(["JSON"])
    }

    if (
      !Array.isArray(input) ||
      !input.length ||
      input.length > 5 ||
      !input.every(
        (item): item is AnalysisOutputRequest =>
          typeof item === "string" && Object.hasOwn(aliases, item)
      )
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
    const configuration = definition.mediaInfo
    target.options.format = configuration.format
    target.options.full = configuration.full

    return definition.generationName
  },
})
