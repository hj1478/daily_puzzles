"""Exact: smallest k with P(|heads - 200| <= k) >= 0.95 for 400 fair flips."""
from fractions import Fraction
from math import comb
from common import exact


def compute():
    k = 0
    while Fraction(sum(comb(400, h) for h in range(200 - k, 200 + k + 1)), 2**400) < Fraction(95, 100):
        k += 1
    return exact(k)


if __name__ == "__main__":
    print(compute())
