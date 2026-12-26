"""Edge detection: first-derivative operators, Marr-Hildreth and Canny."""

from __future__ import annotations

import numpy as np
from scipy import ndimage

from app.processing.common import as_float

Steps = list[tuple[str, np.ndarray]]

SOBEL_X = np.array([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]], np.float32) / 8
PREWITT_X = np.array([[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]], np.float32) / 6


def gradient(image: np.ndarray, kernel_x: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """(Gx, Gy) by correlation with a 3×3 derivative kernel and its transpose."""
    img = as_float(image)
    gx = ndimage.correlate(img, kernel_x, mode="reflect")
    gy = ndimage.correlate(img, kernel_x.T, mode="reflect")
    return gx, gy


def gradient_magnitude(image: np.ndarray, operator: str) -> tuple[np.ndarray, Steps]:
    """|∇I| = √(Gx² + Gy²) with the Sobel or Prewitt kernels."""
    gx, gy = gradient(image, SOBEL_X if operator == "sobel" else PREWITT_X)
    return np.hypot(gx, gy), [("gx", gx), ("gy", gy)]


def marr_hildreth(image: np.ndarray, sigma: float, threshold_pct: float
                  ) -> tuple[np.ndarray, Steps]:
    """Marr-Hildreth (1980): edges are zero-crossings of the Laplacian of Gaussian.

    The scale-normalised response σ²∇²(G_σ * I) is computed; a pixel is an edge when the
    response changes sign against a right or lower neighbour and the jump exceeds
    `threshold_pct` % of the largest jump (which discards weak, noise-driven crossings).
    """
    log = (sigma**2) * ndimage.gaussian_laplace(as_float(image), sigma=sigma, mode="reflect")
    jump = np.zeros_like(log)
    for axis in (0, 1):
        nxt = np.roll(log, -1, axis=axis)
        crossing = np.sign(log) != np.sign(nxt)
        strength = np.where(crossing, np.abs(log - nxt), 0)
        if axis == 0:
            strength[-1, :] = 0
        else:
            strength[:, -1] = 0
        jump = np.maximum(jump, strength)
    edges = jump > threshold_pct / 100 * jump.max()
    return edges, [("log_response", log)]


def _non_maximum_suppression(magnitude: np.ndarray, gx: np.ndarray, gy: np.ndarray
                             ) -> np.ndarray:
    """Keep pixels that are local maxima along the gradient direction (4 sectors)."""
    angle = (np.rad2deg(np.arctan2(gy, gx)) + 180) % 180
    sector = (np.round(angle / 45) % 4).astype(np.int8)  # 0°, 45°, 90°, 135°
    padded = np.pad(magnitude, 1)
    rows, cols = magnitude.shape

    def neighbour(dy: int, dx: int) -> np.ndarray:
        return padded[1 + dy : 1 + dy + rows, 1 + dx : 1 + dx + cols]

    # (dy, dx) of the neighbour lying along each gradient direction (rows grow downwards).
    offsets = {0: (0, 1), 1: (1, 1), 2: (1, 0), 3: (1, -1)}
    keep = np.zeros_like(magnitude, dtype=bool)
    for s, (dy, dx) in offsets.items():
        is_max = (magnitude >= neighbour(dy, dx)) & (magnitude >= neighbour(-dy, -dx))
        keep |= (sector == s) & is_max
    return np.where(keep, magnitude, 0)


def canny(image: np.ndarray, sigma: float, low_pct: float, high_pct: float
          ) -> tuple[np.ndarray, Steps]:
    """Canny (1986), written out stage by stage.

    1. Gaussian smoothing, 2. Sobel gradient, 3. non-maximum suppression,
    4. hysteresis: weak pixels (≥ low) survive only when connected (8-neighbourhood)
       to a strong pixel (≥ high). Thresholds are percentages of the maximum gradient.
    """
    smoothed = ndimage.gaussian_filter(as_float(image), sigma=sigma, mode="reflect")
    gx, gy = gradient(smoothed, SOBEL_X)
    magnitude = np.hypot(gx, gy)
    thin = _non_maximum_suppression(magnitude, gx, gy)
    peak = float(thin.max()) or 1.0
    high = thin >= max(high_pct, low_pct) / 100 * peak
    weak = thin >= low_pct / 100 * peak
    labels, count = ndimage.label(weak, structure=np.ones((3, 3), bool))
    connected = np.zeros(count + 1, bool)
    connected[np.unique(labels[high])] = True
    connected[0] = False
    edges = connected[labels]
    steps = [("smoothed", smoothed), ("gradient_magnitude", magnitude),
             ("non_maximum_suppression", thin)]
    return edges, steps
