import { RouterProvider } from "@tanstack/react-router"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { getRouter } from "./router"

import "./app.css"

const root = document.getElementById("root")
if (!root) {
  throw new Error("Missing app root")
}
const router = getRouter()
if (root.hasAttribute("data-static")) {
  await router.load()
  document.head.querySelectorAll('title,meta[name="description"]').forEach((node) => node.remove())
  root.removeAttribute("data-static")
}
createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
)
