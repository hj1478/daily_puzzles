"""Exact: build the game-by-game stakes backwards, then check on every possible series that the
strategy ends at exactly +100 or -100."""
from fractions import Fraction
from functools import lru_cache
from itertools import product
from common import exact


@lru_cache(maxsize=None)
def W(i, j):
    if i == 3:
        return Fraction(100)
    if j == 3:
        return Fraction(-100)
    return (W(i + 1, j) + W(i, j + 1)) / 2


def stake(i, j):
    return (W(i + 1, j) - W(i, j + 1)) / 2


def compute():
    for results in product((True, False), repeat=5):
        i = j = 0
        pnl = Fraction(0)
        for won in results:
            if i == 3 or j == 3:
                break
            s = stake(i, j)
            pnl += s if won else -s
            i, j = (i + 1, j) if won else (i, j + 1)
        assert pnl == (100 if i == 3 else -100)
    return exact(stake(0, 0))


if __name__ == "__main__":
    print(compute())
