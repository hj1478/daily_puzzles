"""Exact: smallest n for which P(some collision among n hashes into 10^6 values) >= 1/2."""
from common import exact


def compute():
    N = 10**6
    p_none, n = 1.0, 0
    while 1 - p_none < 0.5:
        p_none *= 1 - n / N   # the (n+1)-th object avoids the n values already used
        n += 1
    return exact(n)


if __name__ == "__main__":
    print(compute())
