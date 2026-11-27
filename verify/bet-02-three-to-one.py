"""Exact: expected profit from the outcome table; break-even probability by exact linear interpolation."""
from fractions import Fraction
from common import exact


def ev(p):
    outcomes = [(p, Fraction(3)), (1 - p, Fraction(-1))]   # (probability, profit per dollar staked)
    return sum(pr * x for pr, x in outcomes)


def compute():
    lo, hi = Fraction(0), Fraction(1)
    root = lo + (hi - lo) * (0 - ev(lo)) / (ev(hi) - ev(lo))  # ev is linear in p
    assert ev(root) == 0
    return {"ev_per_dollar": exact(ev(Fraction(3, 10))), "break_even_probability": exact(root)}


if __name__ == "__main__":
    print(compute())
