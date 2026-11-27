"""Exact: find N for which the expected largest of 5 serials drawn from 1..N equals 60."""
from fractions import Fraction
from math import comb
from common import exact


def expected_max(N, k=5):
    return sum(Fraction(m * comb(m - 1, k - 1), comb(N, k)) for m in range(k, N + 1))


def compute():
    N = 60
    while expected_max(N) < 60:
        N += 1
    assert expected_max(N) == 60
    # and the estimator m(1 + 1/k) - 1 is unbiased at that N
    est = sum(Fraction(comb(m - 1, 4), comb(N, 5)) * (Fraction(6, 5) * m - 1) for m in range(5, N + 1))
    assert est == N
    return exact(N)


if __name__ == "__main__":
    print(compute())
