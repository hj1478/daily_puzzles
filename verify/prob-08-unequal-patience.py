"""Monte Carlo: two uniform arrival times; Ana waits 10 minutes, Ben waits 20."""
from common import monte_carlo, rng


def compute():
    r = rng()
    n = 4_000_000
    a, b = r.uniform(0, 60, n), r.uniform(0, 60, n)
    meet = ((b >= a) & (b - a <= 10)) | ((a > b) & (a - b <= 20))
    return monte_carlo(meet)


if __name__ == "__main__":
    print(compute())
