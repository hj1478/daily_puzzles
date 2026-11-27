"""Exact: try every 'keep the first roll if it is at least t' rule and take the best."""
from fractions import Fraction
from common import exact


def compute():
    faces = range(1, 9)
    reroll = Fraction(sum(faces), 8)
    best = max(sum(Fraction(x if x >= t else reroll) for x in faces) / 8 for t in range(1, 10))
    return exact(best)


if __name__ == "__main__":
    print(compute())
