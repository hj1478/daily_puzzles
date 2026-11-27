"""Exact: best decision rule with and without knowing the value; the difference is the value of information."""
from fractions import Fraction
from itertools import product
from common import exact

PRICE = 90
VALUES = [(Fraction(1, 2), 120), (Fraction(1, 2), 70)]


def compute():
    # Without information the action cannot depend on the value.
    blind = max(sum(p * (v - PRICE) * buy for p, v in VALUES) for buy in (0, 1))
    # With information: one buy/pass choice per possible value.
    informed = max(sum(p * (v - PRICE) * buy for (p, v), buy in zip(VALUES, rule))
                   for rule in product((0, 1), repeat=len(VALUES)))
    return exact(informed - blind)


if __name__ == "__main__":
    print(compute())
