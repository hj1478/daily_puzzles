"""Exact: probability that none of 500 pages has a typo when each has one with probability 1/250."""
from common import exact


def compute():
    return exact((1 - 1 / 250) ** 500)


if __name__ == "__main__":
    print(compute())
