"""Exact: enumerate all 720 permutations and count those with exactly two fixed points."""
from itertools import permutations
from common import exact


def compute():
    return exact(sum(1 for p in permutations(range(6)) if sum(i == v for i, v in enumerate(p)) == 2))


if __name__ == "__main__":
    print(compute())
