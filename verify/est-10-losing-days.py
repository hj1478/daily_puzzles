"""Exact: normal probabilities of a losing year and a losing day at annual Sharpe 1 (252 days)."""
import math
from common import exact


def phi(x):
    return 0.5 * math.erfc(-x / math.sqrt(2))


def compute():
    return {"losing_year": exact(phi(-1.0)), "losing_day": exact(phi(-1.0 / math.sqrt(252)))}


if __name__ == "__main__":
    print(compute())
