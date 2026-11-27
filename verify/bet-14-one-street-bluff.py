"""Exact: solve the 4 x 2 zero-sum game between your pure strategies and call/fold."""
from fractions import Fraction
from itertools import combinations, product
from common import exact

HALF = Fraction(1, 2)


def gain(action, winner, opp_calls):
    if action == "check":
        return 2 if winner else 0
    if not opp_calls:
        return 2
    return 3 if winner else -1


def compute():
    # Your pure strategies: (action with the winner, action with the loser).
    pures = list(product(("bet", "check"), repeat=2))
    # Expected gain of each pure strategy as a line in c = P(opponent calls): a + b * c
    lines = []
    for with_winner, with_loser in pures:
        at = [HALF * gain(with_winner, True, calls) + HALF * gain(with_loser, False, calls) for calls in (False, True)]
        lines.append((at[0], at[1] - at[0]))

    def best_reply(c):
        return max(a + b * c for a, b in lines)

    # The opponent minimizes your best reply; the minimum of this convex piecewise-linear
    # function is at an endpoint or where two lines cross.
    candidates = {Fraction(0), Fraction(1)}
    for (a1, b1), (a2, b2) in combinations(lines, 2):
        if b1 != b2:
            c = (a2 - a1) / (b1 - b2)
            if 0 <= c <= 1:
                candidates.add(c)
    c_star = min(candidates, key=best_reply)
    value = best_reply(c_star)

    # Your mix: among "always bet the winner" strategies, the bluff frequency that makes the
    # opponent indifferent between calling and folding.
    def your_gain(beta, calls):
        return HALF * gain("bet", True, calls) + HALF * (beta * gain("bet", False, calls) + (1 - beta) * 0)

    # your_gain is linear in beta for each reply: solve gain(fold) = gain(call)
    f0, f1 = your_gain(Fraction(0), False), your_gain(Fraction(1), False)
    c0, c1 = your_gain(Fraction(0), True), your_gain(Fraction(1), True)
    beta = (c0 - f0) / ((f1 - f0) - (c1 - c0))
    assert your_gain(beta, False) == your_gain(beta, True) == value
    return {"bluff_frequency": exact(beta), "call_frequency": exact(c_star), "game_value": exact(value)}


if __name__ == "__main__":
    print(compute())
