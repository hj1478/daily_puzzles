#!/usr/bin/env python3
"""Validate /problems/*.json and /index/*.json against the schemas in README.md.

    python tools/validate.py
    python tools/validate.py --require-counts   also enforce the 60-problem spread

Exit status is non-zero on any error.
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VOCAB = json.loads((ROOT / "templates.json").read_text(encoding="utf-8"))
CATEGORIES = set(VOCAB["categories"])
TEMPLATES = set(VOCAB["templates"])

PROBLEM_KEYS = {"id", "title", "category", "template", "difficulty", "statement",
                "hints", "answer", "solution", "cue", "verify"}
ANSWER_KEYS = {"text", "value", "estimate", "accept"}

BOOK_KEYS = {"book", "source", "title", "author", "page_offset", "entries"}
BOOK_OPTIONAL = {"pdf_pages", "notes"}
ENTRY_KEYS = {"id", "source", "chapter", "problem", "problem_page", "solution_page",
              "category", "template", "difficulty", "cue"}
# The index is metadata only. These limits make it hard to paste a problem
# statement or a solution into it by accident.
MAX_CUE_CHARS = 160
MAX_CHAPTER_CHARS = 80
MAX_PROBLEM_LABEL_CHARS = 16

errors: list[str] = []


def err(where: str, msg: str) -> None:
    errors.append(f"{where}: {msg}")


def is_number_like(v) -> bool:
    if isinstance(v, bool):
        return False
    if isinstance(v, (int, float)):
        return True
    if isinstance(v, str):
        try:
            Fraction(v)
            return True
        except (ValueError, ZeroDivisionError):
            return False
    return False


def balanced_math(s: str) -> bool:
    return (s.count("\\(") == s.count("\\)")) and (s.count("\\[") == s.count("\\]"))


def validate_problem(path: Path, seen: set[str]) -> dict | None:
    w = path.name
    try:
        p = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        err(w, f"invalid JSON: {e}")
        return None
    missing = PROBLEM_KEYS - set(p)
    extra = set(p) - PROBLEM_KEYS
    if missing:
        err(w, f"missing keys: {sorted(missing)}")
        return None
    if extra:
        err(w, f"unknown keys: {sorted(extra)}")
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", str(p["id"])):
        err(w, "id must be lower-case words joined by hyphens")
    if p["id"] != path.stem:
        err(w, f"id {p['id']!r} must equal the file name")
    if p["id"] in seen:
        err(w, "duplicate id")
    seen.add(p["id"])
    if p["category"] not in CATEGORIES:
        err(w, f"unknown category {p['category']!r}")
    if p["template"] not in TEMPLATES:
        err(w, f"unknown template {p['template']!r} (add it to templates.json)")
    if p["difficulty"] not in (1, 2, 3):
        err(w, "difficulty must be 1, 2 or 3")
    for k in ("title", "statement", "solution", "cue"):
        if not isinstance(p[k], str) or not p[k].strip():
            err(w, f"{k} must be a non-empty string")
        elif not balanced_math(p[k]):
            err(w, f"{k} has unbalanced \\( \\) or \\[ \\] math delimiters")
    if not (isinstance(p["hints"], list) and len(p["hints"]) == 3
            and all(isinstance(h, str) and h.strip() for h in p["hints"])):
        err(w, "hints must be a list of exactly 3 non-empty strings")
    elif not all(balanced_math(h) for h in p["hints"]):
        err(w, "a hint has unbalanced math delimiters")
    a = p["answer"]
    if not isinstance(a, dict) or "text" not in a or "value" not in a:
        err(w, "answer must be an object with 'text' and 'value'")
        return p
    if set(a) - ANSWER_KEYS:
        err(w, f"unknown answer keys: {sorted(set(a) - ANSWER_KEYS)}")
    if not balanced_math(a["text"]):
        err(w, "answer.text has unbalanced math delimiters")
    v = a["value"]
    values = list(v.values()) if isinstance(v, dict) else [v]
    if v is None:
        if p["verify"] is not None:
            err(w, "non-numeric answer (value null) must have verify null")
    else:
        if not values or not all(is_number_like(x) for x in values):
            err(w, "answer.value must be a number, a fraction string like \"3/19\", or an object of those")
        if not (isinstance(p["verify"], str) and re.fullmatch(r"verify/[A-Za-z0-9_\-]+\.py", p["verify"])):
            err(w, "numeric answers need verify: \"verify/<name>.py\"")
        elif not (ROOT / p["verify"]).is_file():
            err(w, f"verify script does not exist: {p['verify']}")
    if ("estimate" in a) != ("accept" in a):
        err(w, "answer.estimate and answer.accept go together")
    if "accept" in a and not (isinstance(a["accept"], (int, float)) and 0 < a["accept"] <= 0.5):
        err(w, "answer.accept must be a relative band in (0, 0.5]")
    if "estimate" in a:
        e = a["estimate"]
        if isinstance(e, dict) != isinstance(v, dict) or (isinstance(e, dict) and not set(e) <= set(v)):
            err(w, "answer.estimate must have the same shape as answer.value")
    return p


def validate_book(path: Path, seen: set[str]) -> None:
    w = f"index/{path.name}"
    try:
        b = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        err(w, f"invalid JSON: {e}")
        return
    missing = BOOK_KEYS - set(b)
    extra = set(b) - BOOK_KEYS - BOOK_OPTIONAL
    if missing:
        err(w, f"missing keys: {sorted(missing)}")
        return
    if extra:
        err(w, f"unknown keys: {sorted(extra)} (the index is metadata only)")
    if b["book"] != path.stem:
        err(w, "'book' must equal the file name")
    if not isinstance(b["page_offset"], int):
        err(w, "page_offset must be an integer (PDF page = printed page + page_offset)")
    if not isinstance(b["entries"], list):
        err(w, "entries must be a list")
        return
    for i, e in enumerate(b["entries"]):
        we = f"{w} entry {i} ({e.get('id', '?')})"
        if set(e) != ENTRY_KEYS:
            err(we, f"keys must be exactly {sorted(ENTRY_KEYS)}; "
                    f"missing {sorted(ENTRY_KEYS - set(e))}, unknown {sorted(set(e) - ENTRY_KEYS)}")
            continue
        if not re.fullmatch(rf"{re.escape(b['book'])}-[a-z0-9.\-]+", str(e["id"])):
            err(we, f"id must look like {b['book']}-<problem>")
        if e["id"] in seen:
            err(we, "duplicate id")
        seen.add(e["id"])
        if e["source"] != b["source"]:
            err(we, "source must match the book's source")
        if e["category"] not in CATEGORIES:
            err(we, f"unknown category {e['category']!r}")
        if e["template"] not in TEMPLATES:
            err(we, f"unknown template {e['template']!r} (add it to templates.json)")
        if e["difficulty"] not in (1, 2, 3):
            err(we, "difficulty must be 1, 2 or 3")
        if not (isinstance(e["problem_page"], int) and e["problem_page"] > 0):
            err(we, "problem_page must be a positive printed page number")
        if not (e["solution_page"] is None or (isinstance(e["solution_page"], int) and e["solution_page"] > 0)):
            err(we, "solution_page must be a positive printed page number or null")
        if not isinstance(e["cue"], str) or not e["cue"].strip():
            err(we, "cue must be a non-empty string")
        elif len(e["cue"]) > MAX_CUE_CHARS or "\n" in e["cue"]:
            err(we, f"cue must be one line of at most {MAX_CUE_CHARS} characters, in your own words")
        if not isinstance(e["chapter"], str) or len(e["chapter"]) > MAX_CHAPTER_CHARS:
            err(we, f"chapter must be a string of at most {MAX_CHAPTER_CHARS} characters")
        if not isinstance(e["problem"], str) or not (0 < len(e["problem"]) <= MAX_PROBLEM_LABEL_CHARS):
            err(we, f"problem must be a short label of at most {MAX_PROBLEM_LABEL_CHARS} characters")


EXTERNAL_KEYS = {"source", "title", "home_url", "fetched", "entries"}
EXTERNAL_ENTRY_KEYS = {"id", "date", "title", "puzzle_url", "solution_url"}


def validate_external(path: Path, seen: set[str]) -> None:
    """External listings are links only: a date, a title and URLs, nothing else."""
    w = f"external/{path.name}"
    try:
        x = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        err(w, f"invalid JSON: {e}")
        return
    if set(x) != EXTERNAL_KEYS:
        err(w, f"keys must be exactly {sorted(EXTERNAL_KEYS)}")
        return
    for i, e in enumerate(x["entries"]):
        we = f"{w} entry {i} ({e.get('id', '?')})"
        if set(e) != EXTERNAL_ENTRY_KEYS:
            err(we, f"keys must be exactly {sorted(EXTERNAL_ENTRY_KEYS)} (links only, no puzzle text)")
            continue
        if e["id"] in seen:
            err(we, "duplicate id")
        seen.add(e["id"])
        if not re.fullmatch(r"\d{4}-\d{2}", str(e["date"])):
            err(we, "date must be YYYY-MM")
        if not isinstance(e["title"], str) or not (0 < len(e["title"]) <= 120):
            err(we, "title must be a short string")
        for k in ("puzzle_url", "solution_url"):
            if not (e[k] is None and k == "solution_url") and not str(e[k]).startswith("https://"):
                err(we, f"{k} must be an https URL")


def main(argv: list[str]) -> int:
    seen: set[str] = set()
    problems = []
    for f in sorted((ROOT / "problems").glob("*.json")):
        p = validate_problem(f, seen)
        if p:
            problems.append(p)
    for f in sorted((ROOT / "index").glob("*.json")):
        validate_book(f, seen)
    for f in sorted((ROOT / "external").glob("*.json")):
        validate_external(f, seen)

    used = {p["verify"] for p in problems if p.get("verify")}
    for f in sorted((ROOT / "verify").glob("*.py")):
        rel = f"verify/{f.name}"
        if f.name != "common.py" and rel not in used:
            err(rel, "verify script is not referenced by any problem")

    if "--require-counts" in argv:
        by = Counter((p["category"], p["difficulty"]) for p in problems)
        for c in sorted(CATEGORIES):
            for d in (1, 2, 3):
                if by[(c, d)] != 5:
                    err("counts", f"{c} difficulty {d}: {by[(c, d)]} problems, expected 5")

    for e in errors:
        print("ERROR", e)
    books = len(list((ROOT / "index").glob("*.json")))
    print(f"{len(problems)} problems, {books} book indexes, {len(errors)} errors")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
