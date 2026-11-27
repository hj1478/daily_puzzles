"""Monte Carlo: tie 24 lace ends in random pairs and count the closed loops."""
import numpy as np
from common import monte_carlo, rng


def compute():
    r = rng()
    trials, laces = 200_000, 12
    loops = np.zeros(trials)
    for t in range(trials):
        ends = r.permutation(2 * laces)      # consecutive entries are tied together
        knot = np.empty(2 * laces, dtype=int)
        knot[ends[0::2]] = ends[1::2]
        knot[ends[1::2]] = ends[0::2]
        seen = np.zeros(2 * laces, dtype=bool)
        count = 0
        for start in range(2 * laces):
            if seen[start]:
                continue
            count += 1
            e = start
            while not seen[e]:
                seen[e] = True
                other = e ^ 1                # ends 2k and 2k+1 belong to lace k
                seen[other] = True
                e = knot[other]
        loops[t] = count
    return monte_carlo(loops)


if __name__ == "__main__":
    print(compute())
