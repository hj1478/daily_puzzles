"""Exact: enumerate all placements of the 5 losers among 12 trades."""
from itertools import combinations
from common import exact


def compute():
    good = 0
    for losers in combinations(range(12), 5):
        s, ok = 0, True
        for i in range(12):
            s += -1 if i in losers else 1
            if s < 0:
                ok = False
                break
        good += ok
    return exact(good)


if __name__ == "__main__":
    print(compute())
