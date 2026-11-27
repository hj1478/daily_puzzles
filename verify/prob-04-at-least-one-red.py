"""Exact: enumerate all pairs of chips."""
from fractions import Fraction
from itertools import combinations
from common import exact


def compute():
    chips = ["R"] * 4 + ["B"] * 8
    pairs = list(combinations(range(12), 2))
    some_red = [p for p in pairs if any(chips[i] == "R" for i in p)]
    both_red = [p for p in some_red if all(chips[i] == "R" for i in p)]
    return exact(Fraction(len(both_red), len(some_red)))


if __name__ == "__main__":
    print(compute())
