"""Helpers shared by the processing modules."""

from __future__ import annotations

import numpy as np


def robust_range(image: np.ndarray) -> float:
    """Spread of the central 98 % of intensities (p1 → p99).

    Intensity-valued parameters (noise σ, bilateral σ_r, Perona-Malik κ…) are given as a
    percentage of this spread so that one default works for CT (HU) and MR (arbitrary units).
    """
    lo, hi = np.percentile(image, [1, 99])
    return float(max(hi - lo, 1e-6))


def percent_of_range(image: np.ndarray, percent: float) -> float:
    return robust_range(image) * float(percent) / 100.0


def as_float(image: np.ndarray) -> np.ndarray:
    return np.asarray(image, dtype=np.float32)
