"""Spatial smoothing and edge-preserving denoising."""

from __future__ import annotations

import numpy as np
from scipy import ndimage

from app.processing.common import as_float, percent_of_range


def gaussian_kernel_1d(sigma: float, truncate: float = 3.0) -> np.ndarray:
    """Sampled, normalised 1-D Gaussian G(x) ∝ exp(−x² / 2σ²) on [−3σ, 3σ]."""
    radius = max(1, int(truncate * sigma + 0.5))
    x = np.arange(-radius, radius + 1, dtype=np.float64)
    kernel = np.exp(-(x**2) / (2 * sigma**2))
    return kernel / kernel.sum()


def gaussian(image: np.ndarray, sigma: float) -> tuple[np.ndarray, np.ndarray]:
    """Separable Gaussian blur: one 1-D convolution along rows, one along columns.

    Returns the image and the 2-D kernel (outer product) for display.
    """
    k = gaussian_kernel_1d(sigma)
    out = ndimage.convolve1d(as_float(image), k, axis=0, mode="reflect")
    out = ndimage.convolve1d(out, k, axis=1, mode="reflect")
    return out, np.outer(k, k)


def median(image: np.ndarray, size: int) -> np.ndarray:
    """Rank filter: each pixel becomes the median of its size×size neighbourhood."""
    size = int(size) | 1  # odd
    return ndimage.median_filter(as_float(image), size=size, mode="reflect")


def bilateral(image: np.ndarray, sigma_spatial: float, sigma_range_pct: float) -> np.ndarray:
    """Bilateral filter (Tomasi & Manduchi, 1998).

        I'(p) = Σ_q G_s(‖p−q‖) G_r(|I(p)−I(q)|) I(q) / Σ_q G_s G_r

    The window is truncated at 2σ_s. σ_r is a percentage of the image's robust range.
    Each neighbour offset is visited once, accumulating numerator and weights together.
    """
    img = as_float(image)
    sigma_r = max(percent_of_range(img, sigma_range_pct), 1e-6)
    radius = max(1, int(np.ceil(2 * sigma_spatial)))
    padded = np.pad(img, radius, mode="reflect")
    num = np.zeros_like(img)
    den = np.zeros_like(img)
    inv_2sr2 = np.float32(1.0 / (2 * sigma_r**2))
    rows, cols = img.shape
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            ws = np.float32(np.exp(-(dy * dy + dx * dx) / (2 * sigma_spatial**2)))
            if ws < 1e-3:
                continue
            shifted = padded[radius + dy : radius + dy + rows, radius + dx : radius + dx + cols]
            diff = shifted - img
            w = ws * np.exp(-(diff * diff) * inv_2sr2)
            num += w * shifted
            den += w
    return num / den


def perona_malik(image: np.ndarray, iterations: int, kappa_pct: float, step: float) -> np.ndarray:
    """Perona-Malik anisotropic diffusion (1990), exponential conductance.

        ∂I/∂t = div( c(|∇I|) ∇I ),   c(g) = exp(−(g/κ)²)

    Explicit 4-neighbour scheme, stable for step ≤ 0.25. Borders are zero-flux
    (Neumann): the gradient across the image edge is 0, so nothing wraps around.
    κ is a percentage of the image's robust range.
    """
    img = as_float(image).copy()
    kappa = max(percent_of_range(img, kappa_pct), 1e-6)
    step = float(min(step, 0.25))
    for _ in range(int(iterations)):
        grad_n = np.zeros_like(img)
        grad_s = np.zeros_like(img)
        grad_e = np.zeros_like(img)
        grad_w = np.zeros_like(img)
        grad_n[1:] = img[:-1] - img[1:]
        grad_s[:-1] = img[1:] - img[:-1]
        grad_w[:, 1:] = img[:, :-1] - img[:, 1:]
        grad_e[:, :-1] = img[:, 1:] - img[:, :-1]
        flux = sum(np.exp(-((g / kappa) ** 2)) * g for g in (grad_n, grad_s, grad_e, grad_w))
        img += step * flux
    return img
