"""Monte Carlo: cut a unit rod at two uniform points, take the median piece."""
import numpy as np
from common import monte_carlo, rng


def compute():
    r = rng()
    cuts = np.sort(r.random((3_000_000, 2)), axis=1)
    pieces = np.column_stack([cuts[:, 0], cuts[:, 1] - cuts[:, 0], 1 - cuts[:, 1]])
    return monte_carlo(np.median(pieces, axis=1))


if __name__ == "__main__":
    print(compute())
