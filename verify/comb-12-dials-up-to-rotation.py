"""Exact: enumerate all 2^8 colourings and count distinct ones up to rotation."""
from itertools import product
from common import exact


def compute():
    canon = {min(c[k:] + c[:k] for k in range(8)) for c in product("RB", repeat=8)}
    return exact(len(canon))


if __name__ == "__main__":
    print(compute())
