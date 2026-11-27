"""Exact (numerical): maximize your guaranteed payoff over the probability of Heads by ternary search."""
from common import exact

# PAYOFF[your choice][opponent's choice], amounts paid to you
PAYOFF = {"H": {"H": 3, "T": -2}, "T": {"H": -2, "T": 1}}


def guaranteed(p):
    return min(p * PAYOFF["H"][o] + (1 - p) * PAYOFF["T"][o] for o in "HT")


def compute():
    lo, hi = 0.0, 1.0
    for _ in range(300):
        a, b = lo + (hi - lo) / 3, hi - (hi - lo) / 3
        if guaranteed(a) < guaranteed(b):
            lo = a
        else:
            hi = b
    p = (lo + hi) / 2
    return {"p_heads": exact(p), "value": exact(guaranteed(p))}


if __name__ == "__main__":
    print(compute())
