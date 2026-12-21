import cloudflare from "@cloudflare/oxlint-config"
import { defineConfig } from "oxlint"

export default defineConfig({
  extends: [cloudflare],
  env: { ...cloudflare.env, browser: true, node: true },
  options: { typeAware: true, denyWarnings: true, reportUnusedDisableDirectives: "error" },
  plugins: ["typescript", "unicorn", "react", "jsx-a11y", "oxc", "import", "promise", "vitest"],
  jsPlugins: ["@shadcn/lint"],
  settings: { shadcn: { ui: "~/components/ui" } },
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
    "apps/mediapeek/src/routeTree.gen.ts",
    "apps/mediapeek/src/lib/cn-tables.ts",
    "**/mediainfo-bundle.js",
    ".cloudflare/**",
    "dist/**",
    "coverage/**",
  ],
  rules: {
    curly: ["error", "multi-line"],
    "no-warning-comments": ["error", { terms: ["todo", "fixme", "hack", "xxx", "@nocommit"], location: "start" }],
    "typescript/no-unnecessary-condition": "error",
    "typescript/only-throw-error": "error",
    "typescript/consistent-type-exports": "error",

    "import/no-cycle": "error",
    "no-await-in-loop": "off",
    "react-hooks/rules-of-hooks": "error",
    "react-hooks/exhaustive-deps": "error",
    "vitest/no-focused-tests": "error",
    "vitest/no-disabled-tests": "error",
  },
  overrides: [
    { files: ["apps/mediapeek/worker/index.ts"], rules: { "no-console": ["error", { allow: ["log"] }] } },
    { files: ["apps/mediapeek/src/lib/client-logger.ts"], rules: { "no-console": ["error", { allow: ["error"] }] } },
    {
      files: ["apps/mediapeek/src/**/*.{ts,tsx}"],
      rules: {
        "shadcn/no-unknown-classes": "error",
        "shadcn/require-static-classes": "error",
        "shadcn/no-inline-styles": "error",
        "shadcn/no-raw-colors": "error",
        "shadcn/no-arbitrary-values": "error",
        "shadcn/no-restyle": ["error", { allow: ["layout"] }],
      },
    },
  ],
})
