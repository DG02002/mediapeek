const ZIP_LOCAL_FILE_HEADER_SIGNATURE = 0x04_03_4b_50
const ZIP_CENTRAL_DIRECTORY_SIGNATURE = 0x02_01_4b_50
const ZIP_DATA_DESCRIPTOR_SIGNATURE = 0x08_07_4b_50
const UINT32_LIMIT = 0x1_00_00_00_00
export type ArchiveKind = "zip" | "tar"
export type ArchiveCompression = "stored" | "deflate" | "other"
export type ArchiveSizingStatus = "verified" | "estimated"
export type ArchiveSizingSource = "zip-local-header" | "zip-central-directory" | "tar-header" | "unknown"
export const ARCHIVE_SIZING_WARNING =
  "Archive-backed analysis could not verify the inner file size. File size and bitrate may be inaccurate."
export interface ArchiveEntryInspection {
  name: string
  archiveKind: ArchiveKind
  compression: ArchiveCompression
  dataOffset?: number
  compressedSize?: number
  uncompressedSize?: number
  sizeStatus: ArchiveSizingStatus
  sizeSource: ArchiveSizingSource
}

const isZip = (buffer: Uint8Array) =>
  buffer.byteLength > 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04
const isTar = (buffer: Uint8Array) => {
  if (buffer.byteLength <= 262) return false
  const ustarMagic = new TextDecoder().decode(buffer.subarray(257, 262))
  return ustarMagic === "ustar"
}

export const hasArchiveHeader = (buffer: Uint8Array) => isZip(buffer) || isTar(buffer)
const endsWithSlash = (value: string) => value.slice(Math.max(0, value.length - 1)) === "/"
function zipSizes(view: DataView, base: number, start: number, end: number) {
  const raw = (offset: number) => {
    const value = view.getUint32(base + offset, true)
    return value === UINT32_LIMIT - 1 ? undefined : value
  }
  let compressedSize = raw(18)
  let uncompressedSize = raw(22)
  for (let cursor = start; cursor + 4 <= end;) {
    const id = view.getUint16(cursor, true)
    const next = cursor + 4 + view.getUint16(cursor + 2, true)
    if (next > end) break
    if (id === 1) {
      // ZIP64 stores only overflowed fields, in reverse order from the fixed header.
      let position = cursor + 4
      if (uncompressedSize === undefined && position + 8 <= next) {
        uncompressedSize = Number(view.getBigUint64(position, true))
        position += 8
      }
      if (compressedSize === undefined && position + 8 <= next) {
        compressedSize = Number(view.getBigUint64(position, true))
      }
      break
    }
    cursor = next
  }
  return { compressedSize, uncompressedSize }
}

function readZipEntry(buffer: Uint8Array, offset: number, central: boolean) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  const signature = central ? ZIP_CENTRAL_DIRECTORY_SIGNATURE : ZIP_LOCAL_FILE_HEADER_SIGNATURE
  const nameStart = offset + (central ? 46 : 30)
  if (nameStart > buffer.length || view.getUint32(offset, true) !== signature) return null
  const base = offset + (central ? 2 : 0)
  const extraStart = nameStart + view.getUint16(base + 26, true)
  const extraEnd = extraStart + view.getUint16(base + 28, true)
  const headerEnd = extraEnd + (central ? view.getUint16(offset + 32, true) : 0)
  if (headerEnd > buffer.length) return null
  const descriptor = !central && (view.getUint16(base + 6, true) & 8) !== 0
  const { compressedSize, uncompressedSize } = zipSizes(view, base, extraStart, extraEnd)
  // Streaming ZIP writers store zero here and put the real sizes after the data.
  const sizes = descriptor
    ? { compressedSize: compressedSize || undefined, uncompressedSize: uncompressedSize || undefined }
    : { compressedSize, uncompressedSize }
  const verified = !descriptor && sizes.uncompressedSize !== undefined
  const source = central ? "zip-central-directory" : "zip-local-header"
  const method = view.getUint16(base + 8, true)
  const entry: ArchiveEntryInspection = {
    name: new TextDecoder().decode(buffer.subarray(nameStart, extraStart)),
    archiveKind: "zip",
    compression: method === 0 ? "stored" : method === 8 ? "deflate" : "other",
    ...sizes,
    dataOffset: central ? undefined : extraEnd,
    sizeStatus: verified ? "verified" : "estimated",
    sizeSource: verified ? source : "unknown",
  }
  const skip = central || descriptor ? 0 : (sizes.compressedSize ?? 0)
  return { entry, nextOffset: headerEnd + skip, descriptor }
}

const findZipCentralDirectoryEntry = (tailBuffer: Uint8Array, name: string): ArchiveEntryInspection | null => {
  const view = new DataView(tailBuffer.buffer, tailBuffer.byteOffset, tailBuffer.byteLength)
  // Directory offsets are absolute but this buffer may contain only the tail.
  let start = 0
  let end = tailBuffer.length
  for (let position = end - 22; position >= Math.max(0, end - 65_557); position--) {
    if (
      view.getUint32(position, true) !== 0x06_05_4b_50 ||
      position + 22 + view.getUint16(position + 20, true) !== end
    ) {
      continue
    }
    end = position
    let size = view.getUint32(position + 12, true)
    if (position >= 20 && view.getUint32(position - 20, true) === 0x07_06_4b_50) {
      for (let record = position - 76; record >= 0; record--) {
        if (
          view.getUint32(record, true) !== 0x06_06_4b_50 ||
          record + 12 + Number(view.getBigUint64(record + 4, true)) !== position - 20
        ) {
          continue
        }
        size = Number(view.getBigUint64(record + 40, true))
        end = record
        break
      }
    }
    start = Math.max(0, end - size)
    break
  }
  const directory = tailBuffer.subarray(0, end)
  for (let offset = start; offset + 46 <= end;) {
    if (view.getUint32(offset, true) !== ZIP_CENTRAL_DIRECTORY_SIGNATURE) {
      offset += 1
      continue
    }
    const parsed = readZipEntry(directory, offset, true)
    if (!parsed) {
      offset += 1
      continue
    }
    if (parsed.entry.name === name && !endsWithSlash(name)) return parsed.entry
    offset = parsed.nextOffset
  }
  return null
}

const verifyZipEntrySize = (
  entry: ArchiveEntryInspection,
  tailBuffer: Uint8Array | undefined
): ArchiveEntryInspection => {
  if (entry.sizeStatus !== "estimated" || !tailBuffer) return entry
  const centralDirectoryEntry = findZipCentralDirectoryEntry(tailBuffer, entry.name)
  if (centralDirectoryEntry?.uncompressedSize === undefined || centralDirectoryEntry.compressedSize === undefined) {
    return entry
  }
  return {
    ...entry,
    compressedSize: centralDirectoryEntry.compressedSize,
    uncompressedSize: centralDirectoryEntry.uncompressedSize,
    sizeStatus: "verified",
    sizeSource: "zip-central-directory",
  }
}

function findLocalHeader(buffer: Uint8Array, start: number) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  for (let position = buffer.indexOf(0x50, start); position >= 0; position = buffer.indexOf(0x50, position + 1)) {
    if (position + 4 > buffer.length) break
    if (view.getUint32(position, true) === ZIP_LOCAL_FILE_HEADER_SIGNATURE) return position
  }
  return buffer.length
}

function readDataDescriptor(buffer: Uint8Array, entry: ArchiveEntryInspection): ArchiveEntryInspection {
  const { dataOffset, compressedSize } = entry
  if (entry.sizeStatus !== "estimated" || dataOffset === undefined || compressedSize !== undefined) return entry
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  for (
    let position = buffer.indexOf(0x50, dataOffset);
    position >= 0 && position + 16 <= buffer.length;
    position = buffer.indexOf(0x50, position + 1)
  ) {
    const signature = view.getUint32(position, true)
    const signed = signature === ZIP_DATA_DESCRIPTOR_SIGNATURE
    // The signature is optional. Without it, the sizes are the last eight bytes before the next header.
    if (!signed && signature !== ZIP_LOCAL_FILE_HEADER_SIGNATURE && signature !== ZIP_CENTRAL_DIRECTORY_SIGNATURE) {
      continue
    }
    const size = position - dataOffset - (signed ? 0 : 12)
    const sizes = position + (signed ? 8 : -8)
    if (size < 0 || view.getUint32(sizes, true) !== size) continue
    const uncompressedSize = view.getUint32(sizes + 4, true)
    if (!uncompressedSize) return { ...entry, compressedSize: size }
    return { ...entry, compressedSize: size, uncompressedSize, sizeStatus: "verified", sizeSource: "zip-local-header" }
  }
  return entry
}

const inspectZipArchiveEntry = (buffer: Uint8Array, tailBuffer?: Uint8Array): ArchiveEntryInspection | null => {
  let offset = 0
  while (offset + 30 <= buffer.byteLength) {
    const parsed = readZipEntry(buffer, offset, false)
    if (!parsed) return null
    if (!endsWithSlash(parsed.entry.name)) {
      return readDataDescriptor(buffer, verifyZipEntrySize(parsed.entry, tailBuffer))
    }
    // A streamed folder has no data of its own, only an end marker of varying length.
    offset = parsed.descriptor ? findLocalHeader(buffer, parsed.nextOffset) : parsed.nextOffset
  }
  return null
}

const readTarString = (buffer: Uint8Array, start: number, length: number) => {
  let end = start
  const limit = Math.min(start + length, buffer.byteLength)
  while (end < limit && buffer[end] !== 0) {
    end += 1
  }
  return new TextDecoder().decode(buffer.subarray(start, end))
}

const readTarSize = (buffer: Uint8Array, offset: number) => {
  if (buffer[offset + 124] === 0x80) {
    let size = 0
    for (const byte of buffer.subarray(offset + 125, offset + 136)) {
      size = size * 256 + byte
    }
    return size
  }
  const sizeStr = readTarString(buffer, offset + 124, 12).trim()
  return /^[0-7]*$/.test(sizeStr) ? Number.parseInt(sizeStr || "0", 8) : Number.NaN
}

interface TarEntryHeader {
  typeFlag: string
  size: number
  dataOffset: number
  paddedSize: number
  defaultName: string
  name: string
}

const readTarEntryHeader = (buffer: Uint8Array, offset: number, nextNameOverride: string | null): TarEntryHeader => {
  const typeFlag = String.fromCharCode(buffer[offset + 156] ?? 0)
  const size = readTarSize(buffer, offset)
  const dataOffset = offset + 512
  const paddedSize = Math.ceil(size / 512) * 512
  const prefix = buffer[offset + 262] === 0 ? readTarString(buffer, offset + 345, 155) : ""
  const basename = readTarString(buffer, offset, 100)
  const defaultName = prefix ? prefix + "/" + basename : basename
  return { typeFlag, size, dataOffset, paddedSize, defaultName, name: nextNameOverride ?? defaultName }
}

const readTarLongName = (buffer: Uint8Array, header: TarEntryHeader): { name: string; nextOffset: number } | null => {
  if (header.dataOffset + header.size > buffer.byteLength) return null
  return {
    name: readTarString(buffer, header.dataOffset, header.size),
    nextOffset: header.dataOffset + header.paddedSize,
  }
}

function readPax(data: Uint8Array) {
  const fields = new Map<string, string>()
  const decoder = new TextDecoder()
  for (let start = 0; start < data.length;) {
    const space = data.indexOf(32, start)
    if (space < 0) return null
    const length = Number(decoder.decode(data.subarray(start, space)))
    const end = start + length
    if (!Number.isSafeInteger(length) || end <= space + 2 || end > data.length || data[end - 1] !== 10) {
      return null
    }
    const field = decoder.decode(data.subarray(space + 1, end - 1))
    const separator = field.indexOf("=")
    if (separator < 1) return null
    fields.set(field.slice(0, separator), field.slice(separator + 1))
    start = end
  }
  return fields
}

const inspectTarArchiveEntry = (buffer: Uint8Array): ArchiveEntryInspection | null => {
  let offset = 0
  let nextNameOverride: string | null = null
  let nextSize: number | undefined
  while (offset + 512 <= buffer.byteLength) {
    const header = readTarEntryHeader(buffer, offset, nextNameOverride)
    if (!Number.isSafeInteger(header.size)) return null
    if (header.typeFlag === "x" || header.typeFlag === "g") {
      if (header.dataOffset + header.size > buffer.length) return null
      const fields = readPax(buffer.subarray(header.dataOffset, header.dataOffset + header.size))
      if (!fields) return null
      if (header.typeFlag === "x") {
        nextNameOverride = fields.get("path") ?? nextNameOverride
        const size = fields.get("size")
        if (size !== undefined) {
          if (!/^\d+$/.test(size) || !Number.isSafeInteger(Number(size))) return null
          nextSize = Number(size)
        }
      }
      offset = header.dataOffset + header.paddedSize
      continue
    }
    nextNameOverride = null
    if (!header.defaultName) {
      offset += 512
      continue
    }
    if (header.typeFlag === "L") {
      const longName = readTarLongName(buffer, header)
      if (!longName) return null
      nextNameOverride = longName.name
      offset = longName.nextOffset
      continue
    }
    const size = nextSize ?? header.size
    nextSize = undefined
    if (["0", "\0", "7"].includes(header.typeFlag) && header.name && !endsWithSlash(header.name)) {
      return {
        name: header.name,
        archiveKind: "tar",
        compression: "stored",
        dataOffset: header.dataOffset,
        compressedSize: size,
        uncompressedSize: size,
        sizeStatus: "verified",
        sizeSource: "tar-header",
      }
    }
    offset = header.dataOffset + Math.ceil(size / 512) * 512
  }
  return null
}

export interface InspectArchiveEntryOptions {
  tailBuffer?: Uint8Array
}

export const inspectArchiveEntry = (
  buffer: Uint8Array,
  options: InspectArchiveEntryOptions = {}
): ArchiveEntryInspection | null => {
  const entry = isZip(buffer)
    ? inspectZipArchiveEntry(buffer, options.tailBuffer)
    : isTar(buffer)
      ? inspectTarArchiveEntry(buffer)
      : null
  if (entry) entry.name = entry.name.replaceAll(/\p{Cc}/gu, "_")
  return entry
}

export const extractFirstFileFromArchive = (buffer: Uint8Array) => inspectArchiveEntry(buffer)?.name ?? null
