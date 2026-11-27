"""Exact: enumerate all (x1..x4) with 0 <= xi <= 8 summing to 20."""
from itertools import product
from common import exact


def compute():
    return exact(sum(1 for x in product(range(9), repeat=4) if sum(x) == 20))


if __name__ == "__main__":
    print(compute())
