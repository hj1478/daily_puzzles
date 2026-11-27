"""Exact: enumerate all 2^10 sequences."""
from itertools import product
from common import exact


def compute():
    return exact(sum(1 for s in product("UD", repeat=10) if "DD" not in "".join(s)))


if __name__ == "__main__":
    print(compute())
