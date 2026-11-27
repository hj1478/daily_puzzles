"""Exact: enumerate every 4-subset of 15 days and keep those with no two consecutive."""
from itertools import combinations
from common import exact


def compute():
    n = sum(1 for c in combinations(range(15), 4)
            if all(b - a > 1 for a, b in zip(c, c[1:])))
    return exact(n)


if __name__ == "__main__":
    print(compute())
