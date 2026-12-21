export default {
  "*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}": [
    "oxfmt --no-error-on-unmatched-pattern",
    "oxlint --type-aware --type-check --no-error-on-unmatched-pattern",
  ],
  "*.{json,jsonc,yaml,yml,css,md,html}": "oxfmt --no-error-on-unmatched-pattern",
}
