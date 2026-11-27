"""Exact: enumerate (value, trader type, action) and take E[value | buy] and E[value | sell]."""
from fractions import Fraction
from common import exact


def compute():
    half = Fraction(1, 2)
    joint = []  # (probability, value, action)
    for v in (90, 110):
        joint.append((half * Fraction(4, 10), v, "buy" if v == 110 else "sell"))   # informed
        for action in ("buy", "sell"):
            joint.append((half * Fraction(6, 10) * half, v, action))               # uninformed

    def cond_mean(action):
        mass = sum(p for p, _, a in joint if a == action)
        return sum(p * v for p, v, a in joint if a == action) / mass

    return {"ask": exact(cond_mean("buy")), "bid": exact(cond_mean("sell"))}


if __name__ == "__main__":
    print(compute())
