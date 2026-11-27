"""Monte Carlo: four uniform points fit in an arc of 1/3 iff the largest gap is at least 2/3."""
import numpy as np
from common import monte_carlo, rng


def compute():
    r = rng()
    x = np.sort(r.random((3_000_000, 4)), axis=1)
    gaps = np.diff(x, axis=1, append=x[:, [0]] + 1)
    return monte_carlo(gaps.max(axis=1) >= 2 / 3)


if __name__ == "__main__":
    print(compute())
