import fc from "fast-check"
import { afterEach, describe, expect, it, vi } from "vitest"

import { safeMediaFetch } from "../safe-media-fetch.server"
import { validateUrl } from "../server-utils"
import { resolveSource } from "../source-resolver"

describe("outbound media URL policy", () => {
  it.each([
    "file:///etc/passwd",
    "ftp://example.com/file",
    "https://user:pass@example.com/file",
    "http://127.0.0.1",
    "http://10.0.0.1",
    "http://100.64.0.1",
    "http://169.254.169.254",
    "http://172.16.0.1",
    "http://192.168.1.1",
    "http://192.0.2.1",
    "http://224.0.0.1",
    "http://[::]",
    "http://[::1]",
    "http://[fc00::1]",
    "http://[fe80::1]",
    "http://[ff00::1]",
    "http://[2001:db8::1]",
    "http://[::ffff:127.0.0.1]",
  ])("rejects %s", (url) =>
    expect(() => validateUrl(url)).toThrow(/Invalid URL/)
  )

  it.each(["https://example.com/media.mp4", "http://8.8.8.8/file"])(
    "accepts %s",
    (url) => {
      expect(() => validateUrl(url)).not.toThrow()
    }
  )
})

describe("safeMediaFetch redirects", () => {
  afterEach(() => vi.restoreAllMocks())

  it("follows public and relative redirects while preserving range headers", async () => {
    const cancel = vi.fn()

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(new ReadableStream({ cancel }), {
          status: 302,
          headers: { location: "/next" },
        })
      )
      .mockResolvedValueOnce(new Response("media", { status: 200 }))

    const response = await safeMediaFetch("https://example.com/start", {
      headers: { range: "bytes=0-9" },
    })

    expect(await response.text()).toBe("media")
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [, redirectedCall] = fetchMock.mock.calls

    const [redirectedInput, redirectedInit] = redirectedCall
    expect(redirectedInput).toBeInstanceOf(URL)

    expect(String(redirectedInput)).toBe("https://example.com/next")
    expect(new Headers(redirectedInit?.headers).get("range")).toBe("bytes=0-9")
    expect(cancel).toHaveBeenCalledTimes(1)
  })

  it("rejects private redirects and missing locations", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: "http://127.0.0.1/admin" },
      })
    )
    await expect(safeMediaFetch("https://example.com/start")).rejects.toThrow(
      /private, or reserved/
    )
    vi.restoreAllMocks()
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(null, { status: 302 })
    )
    await expect(safeMediaFetch("https://example.com/start")).rejects.toThrow(
      /Missing Location/
    )
  })

  it("limits redirect chains", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 302, headers: { location: "/again" } })
    )
    await expect(safeMediaFetch("https://example.com/start")).rejects.toThrow(
      /Too many/
    )
  })
})

it("rejects reserved IPv6 and localhost subdomains before issuing a request", async () => {
  const mock = vi.spyOn(globalThis, "fetch")
  try {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(
          "test.localhost.",
          "[64:ff9b::a00:1]",
          "[::ffff:0:a00:1]",
          "[fec0::1]",
          "[100::1]"
        ),
        fc.nat(),
        async (host, id) => {
          await expect(
            safeMediaFetch("https://" + host + "/" + String(id))
          ).rejects.toThrow(/reserved/)
        }
      ),
      { seed: 123 }
    )
    expect(mock).not.toHaveBeenCalled()
  } finally {
    mock.mockRestore()
  }
})
it("switches HEAD to GET on a 303", async () => {
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      new Response(null, { status: 303, headers: { location: "/next" } })
    )
    .mockResolvedValueOnce(new Response(null))
  try {
    await safeMediaFetch("https://example.com/file", { method: "HEAD" })
    expect(mock.mock.calls[1]?.[1]?.method).toBe("GET")
  } finally {
    mock.mockRestore()
  }
})

const blockedIpv4Hosts = [
  "127.0.0.1",
  "0x7f.0.0.1",
  "0177.0.0.1",
  "2130706433",
  "0x7f000001",
  "017700000001",
  "10.0.0.1",
  "0xa.0.0.1",
  "012.0.0.1",
  "167772161",
  "0x0a000001",
  "01200000001",
  "192.168.1.1",
  "0xc0.0xa8.0x1.0x1",
  "0300.0250.01.01",
  "3232235777",
  "0xc0a80101",
  "030052000401",
]

describe("validateUrl", () => {
  it.each(blockedIpv4Hosts)("rejects blocked IPv4 encoding %s", (host) => {
    expect(() => validateUrl(`https://${host}/media.mp4`)).toThrow(
      /local, private, or reserved/
    )
  })

  it.each([
    "8.8.8.8",
    "0x8.0x8.0x8.0x8",
    "010.010.010.010",
    "134744072",
    "0x08080808",
    "01002004010",
  ])("accepts public IPv4 encoding %s", (host) => {
    expect(() => validateUrl(`https://${host}/media.mp4`)).not.toThrow()
  })

  it.each(["[::ffff:127.0.0.1]", "[fc00::1]", "[fe80::1]"])(
    "rejects blocked IPv6 address %s",
    (host) => {
      expect(() => validateUrl(`https://${host}/media.mp4`)).toThrow(
        /local, private, or reserved/
      )
    }
  )

  it("rejects IPv6 zone identifiers and malformed colon hosts", () => {
    expect(() => validateUrl("https://[fe80::1%25eth0]/media.mp4")).toThrow()
    expect(() => validateUrl("https://[1:2:3:4:5:6:7:8:9]/media.mp4")).toThrow()
  })

  it.each(["localhost", "localhost.localdomain", "ip6-localhost"])(
    "rejects local hostname %s",
    (host) => {
      expect(() => validateUrl(`https://${host}/media.mp4`)).toThrow(
        /local, private, or reserved/
      )
    }
  )

  it.each(["example.com", "media.example.org"])(
    "accepts normal hostname %s",
    (host) => {
      expect(() => validateUrl(`https://${host}/media.mp4`)).not.toThrow()
    }
  )
})

describe("resolveSource", () => {
  it.each([
    ["https://drive.google.com/file/d/file_123/view?usp=sharing", "file_123"],
    ["https://drive.google.com/file/d/file-456", "file-456"],
    ["https://drive.google.com/open?id=file_789", "file_789"],
    ["https://drive.google.com/uc?id=file_abc&export=download", "file_abc"],
  ])("resolves a supported Drive file URL: %s", (sourceUrl, fileId) => {
    const result = resolveSource(sourceUrl)

    expect(result.status).toBe("resolved")

    if (result.status !== "resolved") {
      throw new Error("Expected resolution")
    }

    expect(result.provider).toBe("google-drive")
    expect(result.targetUrl).toContain(
      `drive.usercontent.google.com/download?id=${fileId}`
    )
  })

  it("preserves a Drive resource key required by link-shared files", () => {
    const result = resolveSource(
      "https://drive.google.com/file/d/file_123/view?resourcekey=key_456"
    )

    expect(result.status).toBe("resolved")

    if (result.status !== "resolved") {
      throw new Error("Expected resolution")
    }

    expect(new URL(result.targetUrl).searchParams.get("resourcekey")).toBe(
      "key_456"
    )
  })

  it.each([
    [
      "https://drive.google.com/drive/folders/folder_123",
      "folder_not_supported",
    ],
    ["https://drive.google.com/drive/my-drive", "provider_page_not_supported"],
    ["https://1drv.ms/f/example", "provider_page_not_supported"],
    ["https://onedrive.live.com/?id=example", "provider_page_not_supported"],
  ])("rejects an unsupported hosted-source page: %s", (sourceUrl, code) => {
    const result = resolveSource(sourceUrl)

    expect(result.status).toBe("unsupported")

    if (result.status !== "unsupported") {
      throw new Error("Expected unsupported result")
    }

    expect(result.code).toBe(code)
  })

  it("leaves direct HTTP media targets unchanged", () => {
    const sourceUrl = "https://media.example.com/video.mp4?token=abc"
    expect(resolveSource(sourceUrl)).toMatchObject({
      status: "resolved",
      provider: "direct",
      targetUrl: sourceUrl,
    })
  })
})

it("bounds redirect chains and cancels each intermediate response", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.constantFrom(301, 302, 303, 307, 308), { maxLength: 10 }),
      async (statuses) => {
        const cancel = vi.fn()
        let index = 0
        const mock = vi
          .spyOn(globalThis, "fetch")
          .mockImplementation(async () => {
            if (index === statuses.length) {
              return new Response(null)
            }
            return new Response(new ReadableStream({ cancel }), {
              status: statuses[index++],
              headers: { location: "/next" },
            })
          })
        try {
          const response = safeMediaFetch("https://example.com/start", {
            method: "HEAD",
          })
          if (statuses.length > 5) {
            await expect(response).rejects.toThrow(/Too many/)
          } else {
            expect((await response).status).toBe(200)
          }
          expect(cancel).toHaveBeenCalledTimes(Math.min(6, statuses.length))
          expect(mock.mock.calls.length).toBeLessThanOrEqual(6)
        } finally {
          mock.mockRestore()
        }
      }
    )
  )
})
