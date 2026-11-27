"""Exact: years for 6% annual compounding to multiply capital by 10."""
import math
from common import exact


def compute():
    return exact(math.log(10) / math.log(1.06))


if __name__ == "__main__":
    print(compute())
