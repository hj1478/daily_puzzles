"""Exact (numerical): maximize the worst-case payout over the split of $100 by ternary search."""
from common import exact


def worst_case(s):
    return min(2.10 * s, 2.05 * (100 - s))


def compute():
    lo, hi = 0.0, 100.0
    for _ in range(300):
        a, b = lo + (hi - lo) / 3, hi - (hi - lo) / 3
        if worst_case(a) < worst_case(b):
            lo = a
        else:
            hi = b
    s = (lo + hi) / 2
    return {"stake_on_x": exact(s), "guaranteed_profit": exact(worst_case(s) - 100)}


if __name__ == "__main__":
    print(compute())
