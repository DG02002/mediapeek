"""Carry the installed cf CLI and its pnpm links with the verified Worker outputs."""
from pathlib import Path
import tarfile

cli = Path("apps/mediapeek/node_modules/cf")
store = Path("node_modules/.pnpm").resolve()
pending = [cli]
packed = set()

with tarfile.open("release.tar.gz", "w:gz") as archive:
    for app in ("mediapeek", "mediapeek-analyzer"):
        output = Path("apps", app, ".cloudflare/output/v1")
        archive.add(output, arcname=str(output))
    archive.add(cli)
    while pending:
        link = pending.pop()
        package = link.resolve(strict=True).relative_to(store).parts[0]
        if package in packed:
            continue
        packed.add(package)
        directory = Path("node_modules/.pnpm", package)
        archive.add(directory)
        modules = directory / "node_modules"
        for pattern in ("*", "@*/*"):
            pending.extend(path for path in modules.glob(pattern) if path.is_symlink())
