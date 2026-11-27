"""Exact: solve the hitting-time equations on the full 6-vertex graph (no symmetry reduction)."""
import numpy as np
from common import exact


def compute():
    # vertices 0..5, opposite pairs (0,1), (2,3), (4,5); start at 0, target 1
    opposite = {0: 1, 1: 0, 2: 3, 3: 2, 4: 5, 5: 4}
    transient = [v for v in range(6) if v != 1]
    A = np.eye(5)
    for i, v in enumerate(transient):
        for w in range(6):
            if w != v and w != opposite[v] and w != 1:
                A[i, transient.index(w)] -= 1 / 4
    t = np.linalg.solve(A, np.ones(5))
    return exact(t[transient.index(0)])


if __name__ == "__main__":
    print(compute())
