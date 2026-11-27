#!/usr/bin/env python3
"""Step 1 of indexing a book: dump per-page text (and optionally images) to /private/work.

    python tools/pdf_pages.py private/books/mosteller.pdf
    python tools/pdf_pages.py private/books/mosteller.pdf --render --pages 20-45

Writes private/work/<book>/text/0001.txt ... (one file per PDF page) and
private/work/<book>/summary.json with the page count, whether the PDF has a
text layer, and a guess at the page offset (PDF page = printed page + offset).
--render also writes PNGs, which is what you need for a scanned book.

Everything goes under /private, which is git-ignored. Nothing here is committed.
Needs: pip install -r requirements-index.txt
"""
from __future__ import annotations

import argparse
import json
import re
from collections import Counter
from pathlib import Path

import pypdfium2 as pdfium

ROOT = Path(__file__).resolve().parent.parent
NUM_LINE = re.compile(r"^\W{0,3}(\d{1,4})\W{0,3}$")


def page_texts(pdf_path: Path) -> list[str]:
    pdf = pdfium.PdfDocument(str(pdf_path))
    out = []
    for i in range(len(pdf)):
        tp = pdf[i].get_textpage()
        out.append(tp.get_text_range() or "")
    return out


def printed_number(text: str) -> int | None:
    """A page number is usually alone on the first or last non-empty line."""
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    for ln in (lines[-1:] + lines[:1]):
        m = NUM_LINE.match(ln)
        if m:
            return int(m.group(1))
    return None


def guess_offset(texts: list[str]) -> dict:
    votes: Counter[int] = Counter()
    for i, t in enumerate(texts, start=1):
        n = printed_number(t)
        if n is not None:
            votes[i - n] += 1
    if not votes:
        return {"offset": None, "votes": 0, "pages_with_number": 0}
    off, v = votes.most_common(1)[0]
    return {"offset": off, "votes": v, "pages_with_number": sum(votes.values())}


def parse_pages(spec: str | None, n: int) -> list[int]:
    if not spec:
        return list(range(1, n + 1))
    pages: list[int] = []
    for part in spec.split(","):
        a, _, b = part.partition("-")
        pages.extend(range(int(a), int(b or a) + 1))
    return [p for p in pages if 1 <= p <= n]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pdf", type=Path)
    ap.add_argument("--render", action="store_true", help="also write page images (for scanned books)")
    ap.add_argument("--pages", help="PDF pages to render, e.g. 1-30,120 (default: all)")
    ap.add_argument("--scale", type=float, default=1.6, help="render scale; 1.0 is 72 dpi")
    args = ap.parse_args()

    pdf_path = args.pdf.resolve()
    private = (ROOT / "private").resolve()
    if private not in pdf_path.parents:
        raise SystemExit("the PDF must live under /private (git-ignored), e.g. private/books/<book>.pdf")

    work = private / "work" / pdf_path.stem
    (work / "text").mkdir(parents=True, exist_ok=True)
    texts = page_texts(pdf_path)
    for i, t in enumerate(texts, start=1):
        (work / "text" / f"{i:04d}.txt").write_text(t, encoding="utf-8")

    with_text = sum(1 for t in texts if len(t.strip()) > 40)
    summary = {
        "book": pdf_path.stem,
        "pdf_pages": len(texts),
        "pages_with_text": with_text,
        "has_text_layer": with_text > 0.5 * len(texts),
        "page_offset_guess": guess_offset(texts),
    }
    (work / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))
    if not summary["has_text_layer"]:
        print("No usable text layer: this looks like a scan. Re-run with --render and read the images.")

    if args.render:
        (work / "img").mkdir(exist_ok=True)
        pdf = pdfium.PdfDocument(str(pdf_path))
        for p in parse_pages(args.pages, len(pdf)):
            pdf[p - 1].render(scale=args.scale).to_pil().save(work / "img" / f"{p:04d}.png")
        print(f"images in {work / 'img'}")
    print(f"text in {work / 'text'}")


if __name__ == "__main__":
    main()
