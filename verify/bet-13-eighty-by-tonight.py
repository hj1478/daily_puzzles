"""Exact (numerical): value iteration over every staking plan on the $10 grid."""
from common import exact


def compute():
    p = 0.4
    v = [0.0] * 9                      # v[k] = best success probability holding 10k dollars
    v[8] = 1.0
    for _ in range(5000):
        new = v[:]
        for k in range(1, 8):
            new[k] = max(p * v[min(8, k + s)] + (1 - p) * v[k - s] for s in range(1, k + 1))
        if max(abs(a - b) for a, b in zip(new, v)) < 1e-15:
            v = new
            break
        v = new
    return exact(v[3])


if __name__ == "__main__":
    print(compute())
