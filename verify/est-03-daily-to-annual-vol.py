"""Monte Carlo: standard deviation of the sum of 252 independent daily returns with sd 1.2%."""
import numpy as np
from common import mc_estimate, rng


def compute():
    r = rng()
    n = 400_000
    # Use a decidedly non-normal daily return (a fair +/-1.2% coin flip): only the variance matters.
    annual = (2 * r.binomial(252, 0.5, n) - 252) * 0.012
    sd = annual.std(ddof=1)
    return mc_estimate(sd, sd / np.sqrt(2 * (n - 1)))


if __name__ == "__main__":
    print(compute())
