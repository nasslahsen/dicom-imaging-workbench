"""Contrast enhancement.

These operators act on *display intensities* in [0, 1] (the windowed image, like the
8-bit images of a textbook), so equalising a CT redistributes the grey levels you see,
not the full −1024…3071 HU range.
"""

from __future__ import annotations

import numpy as np

BINS = 256


def _cdf(values: np.ndarray, clip_limit: float | None = None) -> np.ndarray:
    """Normalised cumulative histogram of values in [0, 1]; optional CLAHE clipping.

    With clipping, bins above `clip_limit × mean count` are cut and the excess is
    spread uniformly over all bins (one redistribution pass).
    """
    hist = np.bincount(np.minimum((values * BINS).astype(np.int64), BINS - 1).ravel(),
                       minlength=BINS).astype(np.float64)
    if clip_limit is not None:
        limit = clip_limit * hist.sum() / BINS
        excess = np.maximum(hist - limit, 0).sum()
        hist = np.minimum(hist, limit) + excess / BINS
    cdf = np.cumsum(hist)
    return (cdf - cdf[0]) / max(cdf[-1] - cdf[0], 1e-12)


def histogram_equalization(unit: np.ndarray) -> np.ndarray:
    """Global equalisation: I' = CDF(I), which flattens the histogram."""
    cdf = _cdf(unit)
    return cdf[np.minimum((unit * BINS).astype(np.int64), BINS - 1)].astype(np.float32)


def clahe(unit: np.ndarray, clip_limit: float, grid: int) -> np.ndarray:
    """Contrast-Limited Adaptive Histogram Equalisation (Zuiderveld, 1994).

    The image is split into grid × grid tiles; each tile gets a clipped-histogram
    mapping, and every pixel blends the mappings of its four nearest tile centres
    bilinearly, which removes block seams.
    """
    rows, cols = unit.shape
    grid = int(np.clip(grid, 1, min(rows, cols)))
    ty = np.linspace(0, rows, grid + 1).astype(int)
    tx = np.linspace(0, cols, grid + 1).astype(int)
    luts = np.empty((grid, grid, BINS))
    for i in range(grid):
        for j in range(grid):
            luts[i, j] = _cdf(unit[ty[i]:ty[i + 1], tx[j]:tx[j + 1]], clip_limit)

    # Position of every pixel relative to the tile centres, in tile units.
    cy = (ty[:-1] + ty[1:]) / 2
    cx = (tx[:-1] + tx[1:]) / 2
    gy = np.interp(np.arange(rows), cy, np.arange(grid))
    gx = np.interp(np.arange(cols), cx, np.arange(grid))
    y0 = np.floor(gy).astype(int)
    x0 = np.floor(gx).astype(int)
    y1 = np.minimum(y0 + 1, grid - 1)
    x1 = np.minimum(x0 + 1, grid - 1)
    wy = (gy - y0)[:, None]
    wx = (gx - x0)[None, :]

    b = np.minimum((unit * BINS).astype(np.int64), BINS - 1)
    top = (1 - wx) * luts[y0[:, None], x0[None, :], b] + wx * luts[y0[:, None], x1[None, :], b]
    bottom = (1 - wx) * luts[y1[:, None], x0[None, :], b] + wx * luts[y1[:, None], x1[None, :], b]
    return ((1 - wy) * top + wy * bottom).astype(np.float32)


def gamma(unit: np.ndarray, value: float) -> np.ndarray:
    """Power law I' = I^γ: γ < 1 brightens shadows, γ > 1 darkens them."""
    return np.power(np.clip(unit, 0, 1), float(value)).astype(np.float32)


def stretch(unit: np.ndarray, low_pct: float, high_pct: float) -> np.ndarray:
    """Linear stretch of the [p_low, p_high] percentile interval to [0, 1]."""
    lo, hi = np.percentile(unit, [low_pct, high_pct])
    if hi - lo < 1e-6:
        return unit.astype(np.float32)
    return np.clip((unit - lo) / (hi - lo), 0, 1).astype(np.float32)
