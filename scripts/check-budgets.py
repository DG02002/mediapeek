from pathlib import Path


def check(label, actual, limit):
    print(f"{label} {actual:,} / {limit:,}")
    if not 0 < actual <= limit:
        raise SystemExit(f"Missing or over budget: {label}")


sources = (
    path
    for workspace in (Path("apps"), Path("packages"))
    for project in workspace.iterdir()
    for folder in ("src", "app", "worker")
    for path in (project / folder).rglob("*")
    if path.suffix in {".ts", ".tsx", ".css"}
    and not path.name.endswith((".d.ts", ".test.ts", ".test.tsx"))
    and path.name not in {"routeTree.gen.ts", "cn-tables.ts"}
)
check("Source lines", sum(len(path.read_bytes().splitlines()) for path in sources), 9500)


def bundle(project, folder, suffixes, limit):
    root = Path("apps", project, ".cloudflare/output/v1/workers/default", folder)
    size = sum(path.stat().st_size for path in root.rglob("*") if path.suffix in suffixes and path.is_file())
    check(f"{project} {folder} {suffixes[0]} bytes", size, limit)


javascript = (".js", ".mjs", ".cjs")
bundle("mediapeek-analyzer", "bundle", javascript, 50000)
bundle("mediapeek", "bundle", javascript, 30000)
bundle("mediapeek", "assets", javascript, 300000)
bundle("mediapeek", "assets", (".css",), 45000)
bundle("mediapeek", "assets", (".woff2", ".woff", ".ttf", ".otf"), 47000)
