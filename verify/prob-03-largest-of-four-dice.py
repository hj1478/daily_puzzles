"""Exact: enumerate all 6^4 rolls."""
from fractions import Fraction
from itertools import product
from common import exact


def compute():
    hits = sum(1 for roll in product(range(1, 7), repeat=4) if max(roll) == 5)
    return exact(Fraction(hits, 6**4))


if __name__ == "__main__":
    print(compute())
