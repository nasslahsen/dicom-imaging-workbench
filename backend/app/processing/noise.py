"""Noise models for denoising experiments.

A fixed seed makes every preview reproducible: re-rendering a slice (new window,
new colour map) shows the same noise realisation. Intensity parameters are
percentages of the image's robust range.
"""

from __future__ import annotations

import numpy as np

from app.processing.common import as_float, percent_of_range

SEED = 2024


def _rng() -> np.random.Generator:
    return np.random.default_rng(SEED)


def gaussian(image: np.ndarray, sigma_pct: float) -> np.ndarray:
    """Additive white Gaussian noise: I + n, n ~ N(0, σ²)."""
    img = as_float(image)
    return img + _rng().normal(0, percent_of_range(img, sigma_pct), img.shape).astype(np.float32)


def uniform(image: np.ndarray, amplitude_pct: float) -> np.ndarray:
    """Additive uniform noise: I + n, n ~ U(−a, a)."""
    img = as_float(image)
    a = percent_of_range(img, amplitude_pct)
    return img + _rng().uniform(-a, a, img.shape).astype(np.float32)


def salt_and_pepper(image: np.ndarray, density: float) -> np.ndarray:
    """Impulse noise: a fraction `density` of pixels set to the minimum or maximum."""
    img = as_float(image).copy()
    rng = _rng()
    hit = rng.random(img.shape) < density
    salt = rng.random(img.shape) < 0.5
    img[hit & salt] = img.max()
    img[hit & ~salt] = img.min()
    return img


def poisson(image: np.ndarray, peak_counts: float) -> np.ndarray:
    """Photon (shot) noise: the image, shifted to be non-negative, is read as expected
    counts with `peak_counts` at the p99 intensity; each pixel is redrawn from Poisson.

    Simplification: in CT, quantum noise arises in the projections, not the image.
    """
    img = as_float(image)
    lo = float(img.min())
    scale = peak_counts / max(float(np.percentile(img, 99)) - lo, 1e-6)
    counts = _rng().poisson(np.clip(img - lo, 0, None) * scale).astype(np.float32)
    return counts / scale + lo


def speckle(image: np.ndarray, variance: float) -> np.ndarray:
    """Multiplicative noise I·(1 + n), n ~ N(0, v), applied to the non-negative shifted
    image (multiplying signed HU values would be meaningless). Typical of ultrasound."""
    img = as_float(image)
    lo = float(img.min())
    n = _rng().normal(0, np.sqrt(variance), img.shape).astype(np.float32)
    return (img - lo) * (1 + n) + lo
