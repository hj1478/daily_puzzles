"""Exact: log-growth g(f) = 0.5 ln(1+2f) + 0.5 ln(1-f); maximize by bisection on a numerical derivative."""
import math
from common import exact


def g(f):
    return 0.5 * math.log(1 + 2 * f) + 0.5 * math.log(1 - f)


def compute():
    # g is strictly concave on [0, 1): find the root of its slope without using the Kelly formula.
    def slope(f, h=1e-6):
        return (g(f + h) - g(f - h)) / (2 * h)

    lo, hi = 0.01, 0.9
    for _ in range(200):
        mid = (lo + hi) / 2
        if slope(mid) > 0:
            lo = mid
        else:
            hi = mid
    f_star = (lo + hi) / 2
    return {
        "growth_at_half": exact(g(0.5)),
        "kelly_fraction": exact(f_star),
        "growth_at_kelly": exact(g(f_star)),
    }


if __name__ == "__main__":
    print(compute())
