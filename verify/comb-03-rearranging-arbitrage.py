"""Exact: enumerate distinct arrangements of ARBITRAGE with no 'RR'."""
from itertools import permutations
from common import exact


def compute():
    words = {"".join(p) for p in permutations("ARBITRAGE")}
    return exact(sum(1 for w in words if "RR" not in w))


if __name__ == "__main__":
    print(compute())
