import { RouterProvider } from "@tanstack/react-router"
import { createRoot } from "preact/compat/client"
import { StrictMode } from "react"

import { getRouter } from "./router"

import "./app.css"

const root = document.getElementById("root")
if (!root) {
  throw new Error("Missing app root")
}
createRoot(root).render(
  <StrictMode>
    <RouterProvider router={getRouter()} />
  </StrictMode>
)
