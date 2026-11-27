"""Exact: 2^64 increments at 1e9 per second, in years of 365.25 days."""
from common import exact


def compute():
    return exact(2**64 / 1e9 / (365.25 * 86400))


if __name__ == "__main__":
    print(compute())
