"""Exact: enumerate allocations of 12 lots to 4 traders with at least 2 each."""
from itertools import product
from common import exact


def compute():
    return exact(sum(1 for x in product(range(2, 13), repeat=4) if sum(x) == 12))


if __name__ == "__main__":
    print(compute())
