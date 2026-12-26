"""Full-reference image-quality metrics."""

from __future__ import annotations

import numpy as np
from scipy import ndimage


def mse(reference: np.ndarray, test: np.ndarray) -> float:
    diff = reference.astype(np.float64) - test.astype(np.float64)
    return float(np.mean(diff * diff))


def psnr(reference: np.ndarray, test: np.ndarray, data_range: float) -> float:
    """PSNR = 10 log₁₀(L² / MSE) in dB; +∞ for identical images."""
    error = mse(reference, test)
    return float("inf") if error == 0 else float(10 * np.log10(data_range**2 / error))


def ssim(reference: np.ndarray, test: np.ndarray, data_range: float, sigma: float = 1.5
         ) -> float:
    """Mean structural similarity (Wang, Bovik, Sheikh & Simoncelli, 2004).

        SSIM(x, y) = (2μxμy + C₁)(2σxy + C₂) / ((μx² + μy² + C₁)(σx² + σy² + C₂))

    Local statistics use an isotropic Gaussian window (σ = 1.5), C₁ = (0.01 L)²,
    C₂ = (0.03 L)². Borders where the window is truncated are excluded from the mean.
    """
    x = reference.astype(np.float64)
    y = test.astype(np.float64)

    def blur(a: np.ndarray) -> np.ndarray:
        return ndimage.gaussian_filter(a, sigma, truncate=3.5)

    c1 = (0.01 * data_range) ** 2
    c2 = (0.03 * data_range) ** 2
    mx, my = blur(x), blur(y)
    vx = blur(x * x) - mx * mx
    vy = blur(y * y) - my * my
    cxy = blur(x * y) - mx * my
    ssim_map = ((2 * mx * my + c1) * (2 * cxy + c2)) / ((mx**2 + my**2 + c1) * (vx + vy + c2))
    pad = int(3.5 * sigma + 0.5)
    return float(ssim_map[pad:-pad, pad:-pad].mean())
