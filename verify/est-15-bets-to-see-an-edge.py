"""Exact: smallest n for which the expected profit is at least two standard deviations of the profit."""
from fractions import Fraction
from common import exact


def compute():
    p = Fraction(51, 100)
    mean = 2 * p - 1                 # per even-money unit bet
    var = 1 - mean**2
    n = 1
    # n * mean >= 2 * sqrt(n * var)  <=>  n * mean^2 >= 4 * var
    while n * mean**2 < 4 * var:
        n += 1
    return exact(n)


if __name__ == "__main__":
    print(compute())
