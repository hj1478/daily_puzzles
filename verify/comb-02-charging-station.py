"""Exact: enumerate all east/north routes to (6, 4) and keep those through (3, 2)."""
from itertools import combinations
from common import exact


def compute():
    count = 0
    for norths in combinations(range(10), 4):
        x = y = 0
        through = False
        for step in range(10):
            if step in norths:
                y += 1
            else:
                x += 1
            through |= (x, y) == (3, 2)
        count += through
    return exact(count)


if __name__ == "__main__":
    print(compute())
