"""Monte Carlo: roll an 8-sided die until three different faces have appeared."""
import numpy as np
from common import monte_carlo, rng


def compute():
    r = rng()
    n, horizon = 500_000, 60          # P(not finished after 60 rolls) is negligible
    rolls = r.integers(0, 8, (n, horizon))
    rows = np.arange(n)
    new2 = rolls != rolls[:, [0]]
    i2 = new2.argmax(axis=1)           # first roll that differs from the first face
    second = rolls[rows, i2]
    new3 = new2 & (rolls != second[:, None])
    i3 = new3.argmax(axis=1)           # first roll that differs from both
    assert new3.any(axis=1).all()
    return monte_carlo(i3 + 1)


if __name__ == "__main__":
    print(compute())
