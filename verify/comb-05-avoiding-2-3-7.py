"""Exact: direct count."""
from common import exact


def compute():
    return exact(sum(1 for n in range(1, 1001) if n % 2 and n % 3 and n % 7))


if __name__ == "__main__":
    print(compute())
