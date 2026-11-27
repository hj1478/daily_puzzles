"""Exact (numerical): V_{k+1} = E[max(U, V_k)] by the midpoint rule on a fine grid."""
import numpy as np
from common import exact


def compute():
    u = (np.arange(4_000_000) + 0.5) * (100 / 4_000_000)
    v = 0.0
    for _ in range(3):
        v = float(np.maximum(u, v).mean())
    return exact(v)


if __name__ == "__main__":
    print(compute())
