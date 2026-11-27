"""Exact: binomial tail P(X >= 60) for X ~ Bin(100, 1/2)."""
from math import comb
from common import exact


def compute():
    return exact(sum(comb(100, k) for k in range(60, 101)) / 2**100)


if __name__ == "__main__":
    print(compute())
