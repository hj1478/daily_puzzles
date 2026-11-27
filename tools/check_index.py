#!/usr/bin/env python3
"""Check a book index against the PDF it was built from. Local only: CI has no PDF.

    python tools/check_index.py index/mosteller.json --pdf private/books/mosteller.pdf
    python tools/check_index.py index/mosteller.json --pdf ... --sample 10 --seed 3

Checks, for a PDF with a text layer:
  1. page offset: the printed number on a page equals PDF page - page_offset
  2. every entry: the problem label appears on its problem page and its solution page
  3. copy guard: no cue shares a run of 6 or more words with the book's text
--sample N prints N random entries with the PDF pages to open, for the manual
spot-check. It prints page numbers and pass/fail only, never text from the book.
Needs: pip install -r requirements-index.txt
"""
from __future__ import annotations

import argparse
import json
import random
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pdf_pages import NUM_LINE, page_texts, printed_number  # noqa: E402

SHINGLE = 6


def words(s: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", s.lower())


KEYWORDS = r"(?:problem|exercise|question|puzzle|solution|answer|no\.|#)"


def label_on_page(label: str, text: str) -> bool:
    """The label counts only where a problem number would be: after a word such
    as "Problem" or "Solution", or at the start of a line. A bare page number or
    "Chapter 1" does not count."""
    lab = re.escape(label)
    pattern = rf"(?:\b{KEYWORDS}\s*{lab}(?![\d])|^\s*{lab}(?:[.):]|\s+\S))"
    lines = [ln for ln in text.splitlines() if ln.strip() and not NUM_LINE.match(ln.strip())]
    return re.search(pattern, "\n".join(lines), flags=re.I | re.M) is not None


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("index", type=Path)
    ap.add_argument("--pdf", type=Path, required=True)
    ap.add_argument("--sample", type=int, default=0, help="print this many random entries to spot-check by eye")
    ap.add_argument("--seed", type=int, default=1)
    args = ap.parse_args()

    book = json.loads(args.index.read_text(encoding="utf-8"))
    texts = page_texts(args.pdf)
    n = len(texts)
    off = book["page_offset"]
    problems: list[str] = []
    warnings: list[str] = []
    has_text = sum(1 for t in texts if len(t.strip()) > 40) > 0.5 * n

    if book.get("pdf_pages") not in (None, n):
        problems.append(f"pdf_pages is {book['pdf_pages']} in the index but the PDF has {n} pages")

    if has_text:
        seen = agree = 0
        for i, t in enumerate(texts, start=1):
            num = printed_number(t)
            if num is not None:
                seen += 1
                agree += (i - num == off)
        if seen and agree < 0.6 * seen:
            problems.append(f"page_offset {off} matches the printed number on only {agree} of {seen} numbered pages")
        print(f"offset {off}: agrees with {agree}/{seen} pages that show a number")

        shingles = set()
        allw = words(" ".join(texts))
        for i in range(len(allw) - SHINGLE + 1):
            shingles.add(tuple(allw[i:i + SHINGLE]))
    else:
        warnings.append("no text layer: label and copy checks skipped, spot-check by eye")

    rows = []
    for e in book["entries"]:
        row = {"id": e["id"], "problem": e["problem"],
               "problem_pdf_page": e["problem_page"] + off,
               "solution_pdf_page": None if e["solution_page"] is None else e["solution_page"] + off,
               "problem_ok": None, "solution_ok": None}
        for key, pkey in (("problem_ok", "problem_pdf_page"), ("solution_ok", "solution_pdf_page")):
            pg = row[pkey]
            if pg is None:
                continue
            if not 1 <= pg <= n:
                problems.append(f"{e['id']}: {pkey} {pg} is outside the PDF (1..{n})")
                row[key] = False
            elif has_text:
                row[key] = label_on_page(e["problem"], texts[pg - 1])
                if not row[key]:
                    problems.append(f"{e['id']}: label {e['problem']!r} not found on PDF page {pg} ({pkey})")
        if has_text:
            cw = words(e["cue"])
            if any(tuple(cw[i:i + SHINGLE]) in shingles for i in range(len(cw) - SHINGLE + 1)):
                problems.append(f"{e['id']}: cue shares {SHINGLE}+ consecutive words with the book; rewrite it in your own words")
        rows.append(row)

    if args.sample:
        rnd = random.Random(args.seed)
        pick = rnd.sample(rows, min(args.sample, len(rows)))
        print(f"\nSpot-check {len(pick)} entries (seed {args.seed}). Open each PDF page and confirm by eye:")
        print(f"{'id':28} {'prob':>6} {'pdf pg':>7} {'ok':>5} {'sol pg':>7} {'ok':>5}")
        for r in pick:
            print(f"{r['id']:28} {r['problem']:>6} {r['problem_pdf_page']:>7} {str(r['problem_ok']):>5} "
                  f"{str(r['solution_pdf_page']):>7} {str(r['solution_ok']):>5}")

    for w in warnings:
        print("WARN ", w)
    for p in problems:
        print("ERROR", p)
    print(f"\n{len(book['entries'])} entries, {len(problems)} errors")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
