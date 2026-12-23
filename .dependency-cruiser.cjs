// @ts-check
const ROOTS = "(?:packages/shared/src|apps/mediapeek-analyzer/src|apps/mediapeek/src/modules)"
const MODULE_INTERNALS = `^${ROOTS}/[^/]+/[^/]+/`
const FIXTURE_SCRIPT = "^scripts/generate-dev-fixtures[.]ts$"

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "entrypoint-boundary-from-app",
      severity: "error",
      comment:
        "Code outside a deep module may import only its root entry points, never anything in subfolders (lib/, tests/, etc.).",
      from: { pathNot: [`^${ROOTS}/[^/]+/`, FIXTURE_SCRIPT] },
      to: { path: MODULE_INTERNALS },
    },
    {
      name: "entrypoint-boundary-from-fixture-script",
      severity: "error",
      comment:
        "The development fixture script runs MediaInfo directly in Node, where the Worker pool cannot load, so it may import the generated MediaInfo bundle and no other internal file.",
      from: { path: FIXTURE_SCRIPT },
      to: { path: MODULE_INTERNALS, pathNot: "^apps/mediapeek-analyzer/src/mediainfo/lib/mediainfo-bundle[.]js$" },
    },
    {
      name: "entrypoint-boundary-across-modules",
      severity: "error",
      comment:
        "A deep module's files import each other freely, but may reach OTHER modules only through their root entry points.",
      from: { path: `^(${ROOTS})/([^/]+)/`, pathNot: `^${ROOTS}/[^/]+/tests/` },
      to: { path: MODULE_INTERNALS, pathNot: "^$1/$2/" },
    },
    {
      name: "tests-through-entrypoints",
      severity: "error",
      comment:
        "A module's tests/ may import any module's root entry points and own tests/ fixtures, never any subfolder internals.",
      from: { path: `^(${ROOTS})/([^/]+)/tests/` },
      to: { path: MODULE_INTERNALS, pathNot: "^$1/$2/tests/" },
    },
    {
      name: "tests-folder-is-private",
      severity: "error",
      comment: "A module's tests/ folder is reachable only from tests.",
      from: { pathNot: `^${ROOTS}/[^/]+/tests/` },
      to: { path: `^${ROOTS}/[^/]+/tests/` },
    },
    {
      name: "no-worker-imports-in-spa",
      severity: "error",
      comment: "Browser SPA code must never import Worker server code.",
      from: { path: "^apps/mediapeek/src/" },
      to: { path: "^apps/mediapeek/worker/" },
    },
    {
      name: "no-circular",
      severity: "error",
      comment: "No runtime dependency cycles.",
      from: {},
      to: { circular: true, viaOnly: { dependencyTypesNot: ["type-only"] } },
    },
  ],
  options: {
    exclude: { path: "(^|/)(dist|node_modules|[.]cloudflare|[.]wrangler|[.]tanstack)/" },
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    combinedDependencies: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: { extensions: [".ts", ".tsx", ".js", ".jsx", ".json"] },
  },
}
