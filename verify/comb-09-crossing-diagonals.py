"""Exact: count pairs of diagonals of a convex 9-gon whose endpoints interleave."""
from itertools import combinations
from common import exact


def compute():
    n = 9
    diagonals = [(a, b) for a, b in combinations(range(n), 2) if (b - a) % n not in (1, n - 1)]
    crossings = 0
    for (a, b), (c, d) in combinations(diagonals, 2):
        if len({a, b, c, d}) == 4 and (a < c < b) != (a < d < b):
            crossings += 1
    return exact(crossings)


if __name__ == "__main__":
    print(compute())
