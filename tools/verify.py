#!/usr/bin/env python3
"""Run every answer-verification script and compare with the problem JSON.

    python tools/verify.py            all problems
    python tools/verify.py ID [ID..]  only these problem ids

Exit status is non-zero on any mismatch. The tolerances below are global on
purpose: a failing problem gets fixed, the tolerance does not get loosened.
"""
from __future__ import annotations

import importlib.util
import json
import math
import sys
import time
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "verify"))
from common import Result  # noqa: E402

EXACT_REL_TOL = 1e-9   # exact scripts must reproduce the stated value
MC_Z = 4.0             # Monte Carlo estimate must be within 4 standard errors
MC_MAX_REL_SE = 0.005  # ...and the simulation must be precise enough to mean something
MC_REL_FLOOR = 0.1     # scale used for the precision rule when |value| is tiny


def parse_value(v):
    """A stated value is a number or a fraction string such as "99/116"."""
    if isinstance(v, bool):
        raise ValueError("boolean is not a numeric answer")
    if isinstance(v, int):
        return Fraction(v)
    if isinstance(v, float):
        return v
    if isinstance(v, str):
        return Fraction(v)
    raise ValueError(f"unsupported answer value: {v!r}")


def check_one(stated, res: Result) -> str | None:
    """Return an error message, or None if the result matches."""
    want = parse_value(stated)
    if res.method == "exact":
        if isinstance(want, Fraction) and isinstance(res.value, Fraction):
            if want != res.value:
                return f"exact mismatch: stated {want}, computed {res.value}"
            return None
        w, g = float(want), float(res.value)
        if abs(w - g) > EXACT_REL_TOL * max(1.0, abs(w)):
            return f"exact mismatch: stated {w!r}, computed {g!r}"
        return None
    if res.method == "monte_carlo":
        w, g, se = float(want), float(res.value), float(res.stderr)
        if not se > 0:
            return "Monte Carlo result has no standard error"
        if se > MC_MAX_REL_SE * max(abs(w), MC_REL_FLOOR):
            return f"simulation too noisy to verify: stderr {se:.3g} for value {w:.6g}"
        z = abs(w - g) / se
        if z > MC_Z:
            return f"Monte Carlo mismatch: stated {w:.6g}, simulated {g:.6g} +/- {se:.2g} (z = {z:.1f})"
        return None
    return f"unknown method {res.method!r}"


def load_compute(path: Path):
    spec = importlib.util.spec_from_file_location("verify_" + path.stem.replace("-", "_"), path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.compute


def verify_problem(p: dict) -> list[str]:
    errors: list[str] = []
    ans = p["answer"]
    script = ROOT / p["verify"]
    if not script.is_file():
        return [f"verify script not found: {p['verify']}"]
    got = load_compute(script)()
    stated = ans["value"]
    if isinstance(stated, dict):
        if not isinstance(got, dict) or set(got) != set(stated):
            return [f"answer keys {sorted(stated)} do not match script keys {sorted(got) if isinstance(got, dict) else got}"]
        for k in stated:
            err = check_one(stated[k], got[k])
            if err:
                errors.append(f"[{k}] {err}")
    else:
        if isinstance(got, dict):
            return ["script returned several values but the answer has one"]
        err = check_one(stated, got)
        if err:
            errors.append(err)
    # Estimation problems also state the back-of-envelope estimate; it must land
    # inside the band the problem itself promises.
    if "estimate" in ans:
        est, acc = ans["estimate"], ans["accept"]
        pairs = [(k, est[k], stated[k]) for k in est] if isinstance(est, dict) else [("", est, stated)]
        for k, e, v in pairs:
            v = float(parse_value(v))
            e = float(parse_value(e))
            if abs(e - v) > acc * abs(v):
                errors.append(f"{'[' + k + '] ' if k else ''}estimate {e:.6g} is not within {acc:.0%} of true value {v:.6g}")
    return errors


def main(argv: list[str]) -> int:
    only = set(argv)
    files = sorted((ROOT / "problems").glob("*.json"))
    failed = 0
    ran = 0
    for f in files:
        p = json.loads(f.read_text(encoding="utf-8"))
        if only and p["id"] not in only:
            continue
        t0 = time.time()
        try:
            errors = verify_problem(p)
        except Exception as e:  # a crashing script is a failure, not a skip
            errors = [f"{type(e).__name__}: {e}"]
        dt = time.time() - t0
        ran += 1
        if errors:
            failed += 1
            print(f"FAIL  {p['id']}  ({dt:.1f}s)")
            for e in errors:
                print(f"      {e}")
        else:
            print(f"ok    {p['id']}  ({dt:.1f}s)")
    if only and ran != len(only):
        print(f"ERROR: asked for {len(only)} problems, found {ran}")
        return 1
    print(f"\n{ran - failed}/{ran} problems verified")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
