"""Monte Carlo: pick a coin, flip three times, condition on the first two being heads."""
import numpy as np
from common import monte_carlo, rng


def compute():
    r = rng()
    n = 3_000_000
    p = np.array([0.5, 1.0, 0.75])[r.integers(0, 3, n)]
    flips = r.random((3, n)) < p
    kept = flips[2][flips[0] & flips[1]]
    return monte_carlo(kept)


if __name__ == "__main__":
    print(compute())
