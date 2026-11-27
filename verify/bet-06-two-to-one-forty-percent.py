"""Exact (numerical): maximize g(f) = 0.4 ln(1+2f) + 0.6 ln(1-f) by bisection on its numerical slope."""
import math
from common import exact


def g(f):
    return 0.4 * math.log(1 + 2 * f) + 0.6 * math.log(1 - f)


def compute():
    def slope(f, h=1e-6):
        return (g(f + h) - g(f - h)) / (2 * h)

    lo, hi = 0.001, 0.9
    for _ in range(200):
        mid = (lo + hi) / 2
        if slope(mid) > 0:
            lo = mid
        else:
            hi = mid
    f = (lo + hi) / 2
    return {"kelly_fraction": exact(f), "growth_per_bet": exact(g(f))}


if __name__ == "__main__":
    print(compute())
