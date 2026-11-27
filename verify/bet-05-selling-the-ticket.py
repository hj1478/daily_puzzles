"""Exact (numerical): bisection for the sure amount whose utility equals the ticket's expected utility."""
import math
from common import exact


def compute():
    expected_utility = 0.5 * math.sqrt(100) + 0.5 * math.sqrt(0)
    lo, hi = 0.0, 100.0
    for _ in range(200):
        mid = (lo + hi) / 2
        if math.sqrt(mid) < expected_utility:
            lo = mid
        else:
            hi = mid
    return exact((lo + hi) / 2)


if __name__ == "__main__":
    print(compute())
