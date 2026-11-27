"""Exact (numerical integration): E[max of 100 standard normals] = integral of x * 100 * phi(x) * Phi(x)^99 dx."""
import math
import numpy as np
from common import exact


def compute():
    x = np.linspace(-12, 12, 2_400_001)
    dx = x[1] - x[0]
    phi = np.exp(-x * x / 2) / math.sqrt(2 * math.pi)
    # CDF by the trapezoid rule, started from the exact (tiny) value at -12
    Phi = 0.5 * math.erfc(12 / math.sqrt(2)) + np.concatenate([[0.0], np.cumsum((phi[1:] + phi[:-1]) / 2) * dx])
    assert abs(Phi[-1] - 1) < 1e-10 and abs(Phi[1_200_000] - 0.5) < 1e-10
    f = x * 100 * phi * Phi**99
    return exact(float(np.sum((f[1:] + f[:-1]) / 2) * dx))


if __name__ == "__main__":
    print(compute())
