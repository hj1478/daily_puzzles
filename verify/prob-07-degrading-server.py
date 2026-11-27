"""Exact: expected absorption time from the fundamental matrix, (I - Q)^-1 * 1."""
import numpy as np
from common import exact


def compute():
    # transient states: 0 = Healthy, 1 = Degraded
    Q = np.array([[3 / 4, 1 / 4],
                  [1 / 2, 1 / 4]])
    t = np.linalg.solve(np.eye(2) - Q, np.ones(2))
    return exact(t[0])


if __name__ == "__main__":
    print(compute())
