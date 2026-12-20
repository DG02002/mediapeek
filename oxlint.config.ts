import cloudflare from "@cloudflare/oxlint-config"
import { defineConfig } from "oxlint"

export default defineConfig({
  extends: [cloudflare],
  env: { ...cloudflare.env, browser: true, node: true },
  options: {
    typeAware: true,
    denyWarnings: true,
    reportUnusedDisableDirectives: "error",
  },
  plugins: [
    "typescript",
    "unicorn",
    "react",
    "jsx-a11y",
    "oxc",
    "import",
    "promise",
    "vitest",
  ],
  jsPlugins: ["@shadcn/lint"],
  settings: {
    shadcn: { ui: "~/components/ui" },
  },
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    ".agent/**",
    ".agents/**",
    ".claude/**",
    ".codex/**",
    ".gemini/**",
    ".plans/**",
    ".repos/**",
    "apps/mediapeek/src/components/ui/**",
    "apps/mediapeek/src/lib/cn-tables.ts",
    "apps/mediapeek/src/routeTree.gen.ts",
    "**/mediainfo-bundle.js",
    ".cloudflare/**",
    "dist/**",
    "coverage/**",
  ],
  rules: {
    "no-warning-comments": [
      "error",
      { terms: ["todo", "fixme", "hack", "xxx"], location: "start" },
    ],
    // High-signal type-aware rules (powered by tsrs)
    "typescript/no-floating-promises": "error",
    "typescript/no-misused-promises": "error",
    "typescript/await-thenable": "error",
    "typescript/switch-exhaustiveness-check": "error",
    "typescript/no-unnecessary-condition": "error",
    "typescript/return-await": ["error", "in-try-catch"],
    "typescript/only-throw-error": "error",
    "typescript/no-unnecessary-type-assertion": "error",
    "typescript/no-explicit-any": "error",
    "typescript/consistent-type-imports": "error",
    "typescript/consistent-type-exports": "error",

    // Correctness & perf rules tuned for MediaPeek
    "oxc/no-accumulating-spread": "error",
    "import/no-cycle": "error",
    "no-promise-executor-return": "error",
    "no-await-in-loop": "off", // iterative stream/retry loops are intentional
    "react-hooks/rules-of-hooks": "error",
    "react-hooks/exhaustive-deps": "error",
    "vitest/no-focused-tests": "error",
    "vitest/no-disabled-tests": "error",
  },
  overrides: [
    {
      files: ["apps/mediapeek/worker/index.ts"],
      rules: { "no-console": ["error", { allow: ["log"] }] },
    },
    {
      files: ["apps/mediapeek/src/lib/client-logger.ts"],
      rules: { "no-console": ["error", { allow: ["error"] }] },
    },
    {
      files: ["apps/mediapeek/src/**/*.{ts,tsx}"],
      rules: {
        "shadcn/no-raw-colors": "error",
        "shadcn/no-arbitrary-values": "error",
        "shadcn/no-restyle": ["error", { allow: ["layout"] }],
      },
    },
  ],
})
