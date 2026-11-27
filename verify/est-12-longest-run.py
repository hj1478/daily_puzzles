"""Exact: expected longest run of heads in 1000 fair flips, by dynamic programming."""
import numpy as np
from common import exact

N = 1000


def p_longest_below(k):
    """P(no run of k or more heads in N flips). State = length of the current run of heads, 0..k-1."""
    state = np.zeros(k)
    state[0] = 1.0
    for _ in range(N):
        new = np.empty(k)
        new[0] = state.sum() / 2      # tails: the run resets
        new[1:] = state[:-1] / 2      # heads: the run grows; paths that would reach k are dropped
        state = new
    return state.sum()


def compute():
    # E[L] = sum over k >= 1 of P(L >= k); beyond k = 70 the terms are below 1e-17.
    return exact(sum(1 - p_longest_below(k) for k in range(1, 71)))


if __name__ == "__main__":
    print(compute())
