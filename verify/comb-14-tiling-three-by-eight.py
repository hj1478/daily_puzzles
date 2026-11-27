"""Exact: backtracking count of domino tilings of a 3 x 8 board."""
from common import exact

ROWS, COLS = 3, 8


def compute():
    filled = [[False] * COLS for _ in range(ROWS)]

    def count():
        for c in range(COLS):
            for r in range(ROWS):
                if not filled[r][c]:
                    total = 0
                    filled[r][c] = True
                    if r + 1 < ROWS and not filled[r + 1][c]:     # vertical domino
                        filled[r + 1][c] = True
                        total += count()
                        filled[r + 1][c] = False
                    if c + 1 < COLS and not filled[r][c + 1]:     # horizontal domino
                        filled[r][c + 1] = True
                        total += count()
                        filled[r][c + 1] = False
                    filled[r][c] = False
                    return total
        return 1

    return exact(count())


if __name__ == "__main__":
    print(compute())
