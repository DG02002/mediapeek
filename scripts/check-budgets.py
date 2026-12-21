from pathlib import Path


failures = []

def check(label, actual, limit):
    print(f"{label} {actual:,} / {limit:,}")
    if not 0 < actual <= limit:
        failures.append(label)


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

if failures:
    raise SystemExit("Missing or over budget: " + ", ".join(failures))
