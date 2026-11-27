"""Monte Carlo: draws needed to see all 200 values (sum of independent geometric waits is avoided:
simulate the draws directly in blocks)."""
import numpy as np
from common import monte_carlo, rng


def compute():
    r = rng()
    trials, n, horizon = 12_000, 200, 4000   # P(not done after 4000 draws) ~ 200 * e^-20
    counts = np.empty(trials)
    for t in range(trials):
        draws = r.integers(0, n, horizon)
        _, first = np.unique(draws, return_index=True)
        assert first.size == n
        counts[t] = first.max() + 1
    return monte_carlo(counts)


if __name__ == "__main__":
    print(compute())
