import { array, assert as assertProperty, integer, property, stringMatching } from "fast-check"
import { it, expect } from "vitest"

import { getAccessibilityFeatures, getMediaBadges } from "../badges"
it("requires separate AD and CC tokens and a positive width for SD", async () => {
  await assertProperty(
    property(stringMatching(/^[a-z]{1,10}$/), (prefix) => {
      expect(getAccessibilityFeatures([{ Title: prefix + "ad" }], [{ Title: prefix + "cc" }])).toMatchObject({
        hasAD: false,
        hasCC: false,
      })
      expect(getAccessibilityFeatures([{ Title: prefix + " (AD)" }], [{ Title: prefix + " [cc]" }])).toMatchObject({
        hasAD: true,
        hasCC: true,
      })
    }),
    { seed: 43 }
  )
  for (const Width of [undefined, 0, -1]) {
    expect(getMediaBadges({ videoTracks: [{ Width }], audioTracks: [], textTracks: [] })).not.toContain("sd")
  }
})

it("keeps both HDR and Dolby Vision without duplicate badges", async () => {
  await assertProperty(
    property(array(integer({ min: 1, max: 8000 }), { minLength: 1, maxLength: 8 }), (widths) => {
      const badges = getMediaBadges({
        videoTracks: widths.map((Width) => ({ Width, HDR_Format: "Dolby Vision", HDR_Format_Compatibility: "HDR10" })),
        audioTracks: [],
        textTracks: [],
      })
      expect(badges).toEqual(expect.arrayContaining(["hdr", "dolby-vision"]))
      expect(new Set(badges).size).toBe(badges.length)
    }),
    { seed: 45 }
  )
})

it.each([
  [1279, "sd"],
  [1280, "hd"],
  [1366, "hd"],
  [1919, "hd"],
  [1920, "hd"],
  [3839, "hd"],
  [3840, "4k"],
] as const)("shows one resolution badge at %i pixels wide", (Width, badge) => {
  expect(getMediaBadges({ videoTracks: [{ Width }], audioTracks: [], textTracks: [] })).toEqual([badge])
})

it.each([
  ["E-AC-3", "Dolby Digital Plus", "DTS-HD MA 5.1", ["dolby-audio"]],
  ["AC-3", "Dolby Digital", "Dolby Atmos 7.1", ["dolby-audio"]],
  ["AAC", undefined, "Dolby Digital 5.1", []],
  ["DTS", "DTS-HD Master Audio", "Dolby Digital 5.1", ["dts"]],
  ["E-AC-3", "Dolby Digital Plus with Dolby Atmos", undefined, ["dolby-atmos"]],
])("takes the audio badge from %s (%s), not the title %s", (Format, Format_Commercial_IfAny, Title, expected) => {
  const audioTracks = [{ Format, Format_Commercial_IfAny, Title }]
  expect(getMediaBadges({ videoTracks: [], audioTracks, textTracks: [] })).toEqual(expected)
})
