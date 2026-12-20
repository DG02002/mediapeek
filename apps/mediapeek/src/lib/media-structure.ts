export interface MediaStructureObject {
  readonly [key: string]: MediaStructureValue
}

export type MediaStructureArray = ReadonlyArray<MediaStructureValue>

export type MediaStructureValue =
  | null
  | boolean
  | number
  | string
  | MediaStructureArray
  | MediaStructureObject

export type MediaStructurePrimitive = boolean | number | string

function isJsonValue(value: unknown): boolean {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "string" ||
    typeof value === "number"
  ) {
    return true
  }
  if (Array.isArray(value)) {
    return value.every(isJsonValue)
  }
  return typeof value === "object" && Object.values(value).every(isJsonValue)
}
export const isMediaStructureRecord = <Value>(
  value: Value
): value is Value & MediaStructureObject =>
  value !== null && typeof value === "object" && !Array.isArray(value)

export const isMediaStructureValue = <Value>(
  value: Value
): value is Value & MediaStructureValue => isJsonValue(value)

export const isMediaStructureArray = <Value>(
  value: Value
): value is Value & MediaStructureArray => Array.isArray(value)

export const isMediaStructureString = <Value>(
  value: Value
): value is Value & string => typeof value === "string"

export const isMediaStructureNumber = <Value>(
  value: Value
): value is Value & number => typeof value === "number"

const isMediaStructureBoolean = <Value>(
  value: Value
): value is Value & boolean => typeof value === "boolean"

export const isMediaStructurePrimitive = (
  value: unknown
): value is MediaStructurePrimitive =>
  isMediaStructureString(value) ||
  isMediaStructureNumber(value) ||
  isMediaStructureBoolean(value)

export const getMediaStructureString = (
  value: MediaStructureValue | undefined,
  key: string
): string | undefined => {
  if (isMediaStructureRecord(value)) {
    const property = value[key]

    return isMediaStructureString(property) ? property : undefined
  }

  return undefined
}

export const safeMediaStructureString = (
  value: MediaStructureValue | undefined
): string => {
  if (value === null || value === undefined) {
    return ""
  }

  if (isMediaStructureString(value)) {
    return value
  }

  if (isMediaStructureNumber(value) || isMediaStructureBoolean(value)) {
    return String(value)
  }

  if (isMediaStructureArray(value)) {
    return value.map(safeMediaStructureString).join(", ")
  }

  return "[Object]"
}

export const partitionMediaStructureEntries = (value: MediaStructureObject) => {
  const primitives: Array<[string, MediaStructurePrimitive]> = []
  const complex: Array<[string, MediaStructureValue]> = []

  for (const [key, property] of Object.entries(value)) {
    if (isMediaStructurePrimitive(property)) {
      primitives.push([key, property])
    } else if (property !== null) {
      complex.push([key, property])
    }
  }

  return { primitives, complex }
}
