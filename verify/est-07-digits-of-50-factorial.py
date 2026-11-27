"""Exact: count the digits of 50!."""
from math import factorial
from common import exact


def compute():
    return exact(len(str(factorial(50))))


if __name__ == "__main__":
    print(compute())
