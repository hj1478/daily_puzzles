"""Shared helpers for answer-verification scripts.

Every script in /verify defines `compute()` and returns either one Result or a
dict of Results (when the problem has several numeric answers). Build a Result
with one of:

    exact(x)                 x is an int, float or fractions.Fraction
    monte_carlo(samples)     samples is a 1-D array of i.i.d. draws
    mc_estimate(mean, se)    when the script computes its own standard error

tools/verify.py compares the Result with `answer.value` in the problem JSON.
Tolerances live in tools/verify.py and are the same for every problem. If a
check fails, the problem or its answer is wrong: fix that, not the tolerance.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from fractions import Fraction

SEED = 20240229  # fixed so that CI is deterministic


@dataclass
class Result:
    value: object          # Fraction for exact rationals, else float
    stderr: float | None   # None for exact results
    method: str            # "exact" or "monte_carlo"


def exact(x) -> Result:
    if isinstance(x, (int, Fraction)) and not isinstance(x, bool):
        return Result(Fraction(x), None, "exact")
    return Result(float(x), None, "exact")


def monte_carlo(samples) -> Result:
    import numpy as np

    a = np.asarray(samples, dtype=float)
    if a.ndim != 1 or a.size < 1000:
        raise ValueError("monte_carlo needs a 1-D array of at least 1000 draws")
    return Result(float(a.mean()), float(a.std(ddof=1) / math.sqrt(a.size)), "monte_carlo")


def mc_estimate(mean: float, stderr: float) -> Result:
    return Result(float(mean), float(stderr), "monte_carlo")


def rng(offset: int = 0):
    import numpy as np

    return np.random.default_rng(SEED + offset)
