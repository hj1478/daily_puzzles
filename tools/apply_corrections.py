#!/usr/bin/env python3
"""Fold corrections made in the site UI back into /index/*.json.

    python tools/apply_corrections.py daily-puzzles-export.json

The export file comes from the site's Data page. Corrections there override
an entry's template, problem page or solution page, and a book's page offset.
After applying, run tools/validate.py and commit the index change.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENTRY_FIELDS = ("template", "problem_page", "solution_page")


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    export = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    corr = export.get("corrections", {})
    entries = corr.get("entries", {})
    offsets = corr.get("offsets", {})
    changed = 0
    for f in sorted((ROOT / "index").glob("*.json")):
        book = json.loads(f.read_text(encoding="utf-8"))
        dirty = False
        if book["book"] in offsets and offsets[book["book"]] != book["page_offset"]:
            print(f"{book['book']}: page_offset {book['page_offset']} -> {offsets[book['book']]}")
            book["page_offset"] = offsets[book["book"]]
            dirty = True
        for e in book["entries"]:
            for k in ENTRY_FIELDS:
                c = entries.get(e["id"], {})
                if k in c and c[k] != e[k]:
                    print(f"{e['id']}: {k} {e[k]!r} -> {c[k]!r}")
                    e[k] = c[k]
                    dirty = True
        if dirty:
            f.write_text(json.dumps(book, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            changed += 1
    print(f"{changed} index file(s) updated")
    return 0


if __name__ == "__main__":
    sys.exit(main())
