import { readStreamBytesWithinLimit } from "@mediapeek/shared/contracts/stream"

import {
  MAX_PRIVATEBIN_RESPONSE_BYTES,
  PRIVATEBIN_UPLOAD_TIMEOUT_MS,
} from "~/constants"

const privateBinHost = "https://privatebin.net"

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = ""
  const bytes = new Uint8Array(buffer)
  const len = bytes.byteLength

  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i])
  }

  return globalThis.btoa(binary)
}

export async function uploadToPrivateBin(
  content: string,
  signal?: AbortSignal
): Promise<{ url: string; deleteUrl: string }> {
  const { keyBytes, payload } = await encryptPrivateBinContent(content)

  const timeoutSignal = AbortSignal.timeout(PRIVATEBIN_UPLOAD_TIMEOUT_MS)

  const requestSignal = signal
    ? AbortSignal.any([signal, timeoutSignal])
    : timeoutSignal

  const response = await fetch(`${privateBinHost}/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Requested-With": "JSONHttpRequest",
    },
    body: JSON.stringify(payload),
    signal: requestSignal,
  })

  const result = await parsePrivateBinResponse(response, requestSignal)
  const keyBase58 = toBase58(keyBytes)

  return {
    url: `${privateBinHost}/?${result.id}#${keyBase58}`,
    deleteUrl: `${privateBinHost}/?pasteid=${result.id}&deletetoken=${result.deletetoken}`,
  }
}

const encryptPrivateBinContent = async (content: string) => {
  const keyBytes = globalThis.crypto.getRandomValues(new Uint8Array(32))
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(8))
  const iterations = 100_000
  const keySize = 256
  const tagSize = 128

  const passphraseKey = await globalThis.crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "PBKDF2" },
    false,
    ["deriveKey", "deriveBits"]
  )

  const cryptoKey = await globalThis.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    passphraseKey,
    { name: "AES-GCM", length: keySize },
    false,
    ["encrypt"]
  )

  const cryptoParams = [
    arrayBufferToBase64(iv.buffer),
    arrayBufferToBase64(salt.buffer),
    iterations,
    keySize,
    tagSize,
    "aes",
    "gcm",
    "none",
  ]

  const adata = [
    cryptoParams,
    "plaintext", // format
    0, // open_discussion
    0, // burn_after_reading
  ]

  const adataJson = JSON.stringify(adata)
  const adataBytes = new TextEncoder().encode(adataJson)

  const encodedContent = new TextEncoder().encode(
    JSON.stringify({ paste: content })
  )

  const encrypted = await globalThis.crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: adataBytes,
      tagLength: 128,
    },
    cryptoKey,
    encodedContent
  )

  return {
    keyBytes,
    payload: {
      v: 2,
      adata,
      ct: arrayBufferToBase64(encrypted),
      meta: {
        expire: "1week",
      },
    },
  }
}

const parsePrivateBinResponse = async (
  response: Response,
  signal: AbortSignal
) => {
  if (!response.ok) {
    throw new Error(
      `PrivateBin upload failed: ${response.statusText} (${String(response.status)})`
    )
  }

  const responseBody = await readPrivateBinResponseBody(response, signal)
  let json: unknown

  try {
    json = JSON.parse(responseBody)
  } catch {
    throw new Error("PrivateBin returned malformed data.")
  }

  if (
    !json ||
    typeof json !== "object" ||
    !("status" in json) ||
    typeof json.status !== "number"
  ) {
    throw new Error("PrivateBin returned malformed data.")
  }
  if (json.status !== 0) {
    throw new Error(
      "PrivateBin rejected the upload (" + String(json.status) + ")."
    )
  }
  if (
    !("id" in json) ||
    typeof json.id !== "string" ||
    !("deletetoken" in json) ||
    typeof json.deletetoken !== "string"
  ) {
    throw new Error("PrivateBin returned malformed data.")
  }
  return { id: json.id, deletetoken: json.deletetoken }
}

const readPrivateBinResponseBody = async (
  response: Response,
  signal: AbortSignal
) => {
  const reader = response.body?.getReader()

  if (!reader) {
    throw new Error("PrivateBin returned an empty response.")
  }

  try {
    const bytes = await readStreamBytesWithinLimit({
      reader,
      maxBytes: MAX_PRIVATEBIN_RESPONSE_BYTES,
      overflow: "reject",
      signal,
    })

    if (bytes === null) {
      throw new Error("PrivateBin response exceeded the maximum size.")
    }

    return new TextDecoder().decode(bytes)
  } finally {
    reader.releaseLock()
  }
}

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"

function toBase58(bytes: Uint8Array): string {
  let z = 0

  while (z < bytes.length && bytes[z] === 0) {
    z++
  }

  const b58bytes: Array<number> = []

  for (let i = z; i < bytes.length; i++) {
    let carry = bytes[i]

    for (let j = 0; j < b58bytes.length; j++) {
      const x = b58bytes[j] * 256 + carry
      b58bytes[j] = x % 58
      carry = Math.floor(x / 58)
    }

    while (carry > 0) {
      b58bytes.push(carry % 58)
      carry = Math.floor(carry / 58)
    }
  }

  let str = ""

  for (let i = 0; i < z; i++) {
    str += ALPHABET[0]
  }

  for (let i = b58bytes.length - 1; i >= 0; i--) {
    str += ALPHABET[b58bytes[i]]
  }

  return str
}
