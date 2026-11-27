"""Exact: largest subset of 1..20 with no two elements summing to 21, plus one."""
from common import exact


def compute():
    best = 0
    for mask in range(1 << 20):
        size = mask.bit_count()
        if size <= best:
            continue
        # element i+1 and element 20-i sum to 21: bit i pairs with bit 19-i
        rev = int(f"{mask:020b}"[::-1], 2)
        if mask & rev == 0:
            best = size
    return exact(best + 1)


if __name__ == "__main__":
    print(compute())
