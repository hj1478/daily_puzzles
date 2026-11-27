"""Exact: sum the joint binomial probabilities, without using the symmetry argument."""
from fractions import Fraction
from math import comb
from common import exact


def compute():
    total = sum(comb(9, a) * comb(8, b) for a in range(10) for b in range(9) if a > b)
    return exact(Fraction(total, 2**17))


if __name__ == "__main__":
    print(compute())
