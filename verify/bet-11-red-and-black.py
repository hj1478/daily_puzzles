"""Exact: dynamic programme for the value, then an independent check that plays the resulting
stopping rule through all 70 orderings of the deck."""
from fractions import Fraction
from functools import lru_cache
from itertools import combinations
from common import exact


@lru_cache(maxsize=None)
def V(r, b):
    if r == 0:
        return Fraction(0)
    if b == 0:
        return Fraction(r)
    go = Fraction(r, r + b) * (1 + V(r - 1, b)) + Fraction(b, r + b) * (-1 + V(r, b - 1))
    return max(Fraction(0), go)


def compute():
    total, orders = Fraction(0), 0
    for reds in combinations(range(8), 4):
        r, b, won = 4, 4, 0
        for i in range(8):
            if V(r, b) == 0:
                break
            if i in reds:
                r, won = r - 1, won + 1
            else:
                b, won = b - 1, won - 1
        total += won
        orders += 1
    assert total / orders == V(4, 4)
    return exact(V(4, 4))


if __name__ == "__main__":
    print(compute())
