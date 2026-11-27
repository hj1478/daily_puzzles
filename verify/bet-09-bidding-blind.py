"""Exact (numerical): expected profit of every bid on a 0.01 grid, integrating over the owner's value."""
import numpy as np
from common import exact


def compute():
    cells = 10_000                               # value cells of width 0.01 on [0, 100]
    v = (np.arange(cells) + 0.5) * 0.01
    # For a bid on a cell boundary the midpoint rule is exact, because profit is linear in v.
    csum = np.concatenate([[0.0], np.cumsum(v + 30.0)])
    bids = np.arange(cells + 1) * 0.01
    profit = (csum - bids * np.arange(cells + 1)) / cells   # sum over accepted cells of (v + 30 - b)
    i = int(profit.argmax())
    return {"bid": exact(float(bids[i])), "expected_profit": exact(float(profit[i]))}


if __name__ == "__main__":
    print(compute())
