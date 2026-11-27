"""Exact: E[position of first prize] from its probability mass function."""
from fractions import Fraction
from math import comb
from common import exact


def compute():
    # first prize at position k: the other 4 prizes are among the 30 - k later positions
    e = sum(Fraction(k * comb(30 - k, 4), comb(30, 5)) for k in range(1, 27))
    return exact(e)


if __name__ == "__main__":
    print(compute())
