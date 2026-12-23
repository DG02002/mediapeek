import { render, screen } from "@testing-library/react"
import { expect, it } from "vitest"

import { DemoSharing } from "./demo-sharing"

it("explains which report formats are encrypted before sharing", () => {
  render(<DemoSharing />)
  const sharing = screen.getByRole("region", { name: /Share a report with PrivateBin/ })
  expect(sharing).toHaveTextContent(/JSON or text/i)
  expect(sharing).toHaveTextContent(/browser encrypts the report before sending it/i)
})
