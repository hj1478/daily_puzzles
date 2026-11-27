"""Monte Carlo: draw p uniformly, flip 10 times, condition on exactly 7 heads in the first 9."""
from common import monte_carlo, rng


def compute():
    r = rng()
    n = 8_000_000
    p = r.random(n)
    first9 = r.binomial(9, p)
    tenth = r.random(n) < p
    return monte_carlo(tenth[first9 == 7])


if __name__ == "__main__":
    print(compute())
