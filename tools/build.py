#!/usr/bin/env python3
"""Bundle problems and book indexes into /data for the site.

    python tools/build.py                 write data/*.json (enough for local use)
    python tools/build.py --site _site    also assemble the deployable site in _site/
    python tools/build.py --extra-index F add an index file from outside /index (tests)

A static site cannot list a directory, so the browser loads these bundles
instead of the individual files. /data is generated and is not committed.
"""
from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE_FILES = ["index.html", "favicon.svg"]
SITE_DIRS = ["css", "js", "vendor", "data"]


def bundle(extra_index: list[Path]) -> dict:
    problems = [json.loads(f.read_text(encoding="utf-8")) for f in sorted((ROOT / "problems").glob("*.json"))]
    for p in problems:
        p.pop("verify", None)  # the scripts are not shipped with the site
    books = [json.loads(f.read_text(encoding="utf-8"))
             for f in sorted((ROOT / "index").glob("*.json")) + extra_index]
    data = ROOT / "data"
    data.mkdir(exist_ok=True)
    dump = dict(ensure_ascii=False, separators=(",", ":"))
    (data / "problems.json").write_text(json.dumps(problems, **dump), encoding="utf-8")
    (data / "books.json").write_text(json.dumps(books, **dump), encoding="utf-8")
    external = [json.loads(f.read_text(encoding="utf-8")) for f in sorted((ROOT / "external").glob("*.json"))]
    (data / "external.json").write_text(json.dumps(external, **dump), encoding="utf-8")
    shutil.copyfile(ROOT / "templates.json", data / "templates.json")
    return {"problems": len(problems), "books": len(books),
            "book_entries": sum(len(b["entries"]) for b in books)}


def assemble(site: Path) -> None:
    if site.exists():
        shutil.rmtree(site)
    site.mkdir(parents=True)
    for name in SITE_FILES:
        if (ROOT / name).exists():
            shutil.copyfile(ROOT / name, site / name)
    for name in SITE_DIRS:
        shutil.copytree(ROOT / name, site / name)
    (site / ".nojekyll").write_text("", encoding="utf-8")
    pdfs = [p for p in site.rglob("*") if p.suffix.lower() == ".pdf"]
    if pdfs:
        raise SystemExit(f"refusing to build: PDF inside the site: {pdfs}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--site", type=Path, help="assemble the deployable site in this directory")
    ap.add_argument("--extra-index", type=Path, action="append", default=[], help="extra index JSON (tests)")
    args = ap.parse_args()
    counts = bundle(args.extra_index)
    print(f"data/: {counts['problems']} problems, {counts['books']} books, {counts['book_entries']} book entries")
    if args.site:
        assemble(args.site.resolve())
        print(f"site assembled in {args.site}")


if __name__ == "__main__":
    main()
