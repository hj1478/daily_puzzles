"""Exact: enumerate all 2^12 subsets."""
from common import exact


def compute():
    count = 0
    for mask in range(1 << 12):
        s = sum(k + 1 for k in range(12) if mask >> k & 1)
        count += s % 3 == 0
    return exact(count)


if __name__ == "__main__":
    print(compute())
