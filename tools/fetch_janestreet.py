#!/usr/bin/env python3
"""Refresh /external/janestreet.json from the Jane Street puzzle archive.

    python tools/fetch_janestreet.py

Stores a listing only: month, title, and links to the puzzle and its solution
on janestreet.com. Puzzle text and images are not downloaded. The site links
out to them. Uses only the standard library.
"""
from __future__ import annotations

import html
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://www.janestreet.com"
ARCHIVE = BASE + "/puzzles/archive/"
MONTHS = ["january", "february", "march", "april", "may", "june", "july",
          "august", "september", "october", "november", "december"]
ROW = re.compile(
    r'<span class="date">\s*(?P<date>[^<]*?):?\s*</span>\s*'
    r'<span class="name">\s*(?P<name>.*?)\s*</span>'
    r'(?P<rest>.*?)(?=<div class="row puzzle-row|<nav class="paginator"|\Z)', re.S)
LINK = re.compile(r'<a class="(puzzle|solution)-link" href="([^"]+)"')


def get(url: str) -> str | None:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; puzzle-index)"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def parse(page: str) -> list[dict]:
    out = []
    for m in ROW.finditer(page):
        links = dict(LINK.findall(m.group("rest")))
        if "puzzle" not in links:
            continue
        month, _, year = m.group("date").strip().partition(" ")
        if month.lower() not in MONTHS or not year.isdigit():
            continue
        date = f"{year}-{MONTHS.index(month.lower()) + 1:02d}"
        out.append({
            # One puzzle a month, so the month is a stable id. The URL is not: the newest
            # puzzle lives at /current-puzzle/ until the next one is published.
            "id": f"js-{date}",
            "date": date,
            "title": html.unescape(re.sub(r"<[^>]+>", "", m.group("name"))).strip(),
            "puzzle_url": BASE + links["puzzle"],
            "solution_url": BASE + links["solution"] if "solution" in links else None,
        })
    return out


def main() -> int:
    entries, seen = [], set()
    for n in range(1, 200):
        page = get(ARCHIVE if n == 1 else f"{ARCHIVE}page{n}/")
        rows = parse(page) if page else []
        if not rows:
            break
        for e in rows:
            if e["id"] not in seen:
                seen.add(e["id"])
                entries.append(e)
        time.sleep(0.5)  # be polite
    if len(entries) < 20:
        print(f"only {len(entries)} puzzles found: the archive layout has probably changed; file left untouched")
        return 1
    entries.sort(key=lambda e: e["date"], reverse=True)
    out = {
        "source": "Jane Street",
        "title": "Jane Street puzzles",
        "home_url": ARCHIVE,
        "fetched": time.strftime("%Y-%m-%d"),
        "entries": entries,
    }
    (ROOT / "external" / "janestreet.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(entries)} puzzles, {entries[-1]['date']} to {entries[0]['date']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
