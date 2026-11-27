"""Exact (numerical): stationary distribution of the queue-length chain, truncated far in the tail."""
import numpy as np
from common import exact


def compute():
    lam, mu, n = 9.0, 10.0, 600            # per millisecond; 0.9^600 is ~1e-28
    Q = np.zeros((n, n))
    for i in range(n):
        if i + 1 < n:
            Q[i, i + 1] = lam
        if i > 0:
            Q[i, i - 1] = mu
        Q[i, i] = -Q[i].sum()
    A = np.vstack([Q.T[:-1], np.ones(n)])  # pi Q = 0 with sum(pi) = 1
    b = np.zeros(n)
    b[-1] = 1
    pi = np.linalg.solve(A, b)
    k = np.arange(n)
    in_system = float(pi @ k)
    # A Poisson arrival sees the stationary state: it waits for k services, then its own.
    time_in_system = float(pi @ ((k + 1) / mu))
    return {"orders_in_system": exact(in_system), "time_in_system_ms": exact(time_in_system)}


if __name__ == "__main__":
    print(compute())
