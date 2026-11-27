"""Monte Carlo: shuffle 40 cards, count neighbouring positions whose values differ by 1."""
import numpy as np
from common import monte_carlo, rng


def compute():
    r = rng()
    decks = r.permuted(np.tile(np.arange(40), (300_000, 1)), axis=1)
    close = (np.abs(np.diff(decks, axis=1)) == 1).sum(axis=1)
    return monte_carlo(close)


if __name__ == "__main__":
    print(compute())
