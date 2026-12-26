"""Thresholding / segmentation. Each function returns a boolean mask and, where one
exists, the global threshold in the input's units (HU for a raw CT slice)."""

from __future__ import annotations

import numpy as np
from scipy import ndimage

from app.processing.common import as_float, percent_of_range


def otsu_threshold(image: np.ndarray, bins: int = 1024) -> float:
    """Otsu (1979): the threshold t maximising the between-class variance

        σ_B²(t) = ω₀(t) ω₁(t) [μ₀(t) − μ₁(t)]²
    """
    img = as_float(image)
    hist, edges = np.histogram(img, bins=bins)
    centres = (edges[:-1] + edges[1:]) / 2
    p = hist / hist.sum()
    w0 = np.cumsum(p)
    w1 = 1 - w0
    m = np.cumsum(p * centres)
    mu0 = np.divide(m, w0, out=np.zeros_like(m), where=w0 > 0)
    mu1 = np.divide(m[-1] - m, w1, out=np.zeros_like(m), where=w1 > 0)
    between = w0 * w1 * (mu0 - mu1) ** 2
    return float(centres[int(np.argmax(between))])


def otsu(image: np.ndarray) -> tuple[np.ndarray, float]:
    t = otsu_threshold(image)
    return image > t, t


def adaptive(image: np.ndarray, block: int, offset_pct: float) -> np.ndarray:
    """Local-mean threshold: foreground where I exceeds the mean of its block×block
    neighbourhood by more than C (a percentage of the robust range). A positive C keeps
    flat regions, where I equals its local mean, in the background."""
    img = as_float(image)
    local_mean = ndimage.uniform_filter(img, size=int(block) | 1, mode="reflect")
    return img - local_mean > percent_of_range(img, offset_pct)


def percentile(image: np.ndarray, pct: float) -> tuple[np.ndarray, float]:
    """Manual threshold chosen as a percentile of the intensities (modality-agnostic)."""
    t = float(np.percentile(image, pct))
    return image > t, t
