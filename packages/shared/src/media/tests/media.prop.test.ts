import fc from "fast-check"
import { it, expect } from "vitest"

import { getAccessibilityFeatures, getMediaBadges } from "../badges"
it("requires separate AD and CC tokens and a positive width for SD", () => {
  fc.assert(
    fc.property(fc.stringMatching(/^[a-z]{1,10}$/), (prefix) => {
      expect(
        getAccessibilityFeatures(
          [{ Title: prefix + "ad" }],
          [{ Title: prefix + "cc" }]
        )
      ).toMatchObject({ hasAD: false, hasCC: false })
      expect(
        getAccessibilityFeatures(
          [{ Title: prefix + " (AD)" }],
          [{ Title: prefix + " [cc]" }]
        )
      ).toMatchObject({ hasAD: true, hasCC: true })
    }),
    { seed: 43 }
  )
  for (const Width of [undefined, 0, -1]) {
    expect(
      getMediaBadges({
        videoTracks: [{ Width }],
        audioTracks: [],
        textTracks: [],
      })
    ).not.toContain("sd")
  }
})
