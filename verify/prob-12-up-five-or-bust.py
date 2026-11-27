"""Exact: absorbing Markov chain on fortunes 1..7, solved numerically."""
import numpy as np
from common import exact


def compute():
    p, q, n = 0.6, 0.4, 8
    Q = np.zeros((n - 1, n - 1))
    win = np.zeros(n - 1)
    for i, x in enumerate(range(1, n)):
        if x + 1 == n:
            win[i] = p
        else:
            Q[i, i + 1] = p
        if x - 1 >= 1:
            Q[i, i - 1] = q
    A = np.eye(n - 1) - Q
    return {
        "p_reach_8": exact(np.linalg.solve(A, win)[2]),
        "expected_rounds": exact(np.linalg.solve(A, np.ones(n - 1))[2]),
    }


if __name__ == "__main__":
    print(compute())
