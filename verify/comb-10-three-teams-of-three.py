"""Exact: build every split of 9 people into three unlabelled teams of three."""
from itertools import combinations
from common import exact


def compute():
    def splits(people):
        if not people:
            return 1
        first, rest = people[0], people[1:]
        # the team of the first remaining person is determined by choosing 2 teammates
        return sum(splits([p for p in rest if p not in mates]) for mates in combinations(rest, 2))

    return exact(splits(list(range(9))))


if __name__ == "__main__":
    print(compute())
