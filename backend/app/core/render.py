"""Turning float images into display pixels.

Every result is drawn according to its *domain* (see `app.processing.registry.Domain`):
intensities in scanner units go through the viewer's window/level, display-unit images
([0, 1]) are shown as they are, derived maps (gradients, spectra…) are auto-scaled to
their own range, and masks are overlaid on the windowed original.
"""

from __future__ import annotations

import io

import numpy as np
from PIL import Image


def _lut(stops: list[tuple[float, tuple[int, int, int]]]) -> np.ndarray:
    t = np.linspace(0.0, 1.0, 256)
    xs = [s[0] for s in stops]
    return np.stack(
        [np.interp(t, xs, [s[1][c] for s in stops]) for c in range(3)], axis=1
    ).astype(np.uint8)


# Colour maps are piecewise-linear approximations of the matplotlib maps of the same name.
COLORMAPS: dict[str, np.ndarray] = {
    "gray": _lut([(0, (0, 0, 0)), (1, (255, 255, 255))]),
    "bone": _lut([(0, (0, 0, 0)), (0.375, (84, 84, 116)), (0.75, (169, 200, 200)),
                  (1, (255, 255, 255))]),
    "hot": _lut([(0, (0, 0, 0)), (0.375, (255, 0, 0)), (0.75, (255, 255, 0)),
                 (1, (255, 255, 255))]),
    "viridis": _lut([(0, (68, 1, 84)), (0.125, (71, 44, 122)), (0.25, (59, 81, 139)),
                     (0.375, (44, 113, 142)), (0.5, (33, 144, 141)), (0.625, (39, 173, 129)),
                     (0.75, (92, 200, 99)), (0.875, (170, 220, 50)), (1, (253, 231, 37))]),
    "inferno": _lut([(0, (0, 0, 4)), (0.125, (31, 12, 72)), (0.25, (85, 15, 109)),
                     (0.375, (136, 34, 106)), (0.5, (186, 54, 85)), (0.625, (227, 89, 51)),
                     (0.75, (249, 140, 10)), (0.875, (249, 201, 50)), (1, (252, 255, 164))]),
}

MASK_COLOR = np.array([245, 158, 11], np.float32)  # amber, readable on grey anatomy


def window(image: np.ndarray, center: float, width: float) -> np.ndarray:
    """Linear window/level to [0, 1]."""
    width = max(float(width), 1e-6)
    lo = center - width / 2
    return np.clip((image - lo) / width, 0.0, 1.0).astype(np.float32)


def autoscale(image: np.ndarray, symmetric: bool = False) -> np.ndarray:
    """Map a derived map to [0, 1] using robust percentiles of its own values.

    Signed maps (high-pass, Laplacian, Gx…) are scaled symmetrically so that zero is mid-grey.
    """
    image = image.astype(np.float32)
    if symmetric:
        m = float(np.percentile(np.abs(image), 99.5)) or 1.0
        return np.clip(0.5 + image / (2 * m), 0.0, 1.0).astype(np.float32)
    lo, hi = np.percentile(image, [0.5, 99.5])
    if hi - lo < 1e-9:
        lo, hi = float(image.min()), float(image.max()) + 1e-9
    return np.clip((image - lo) / (hi - lo), 0.0, 1.0).astype(np.float32)


def to_rgb(unit: np.ndarray, colormap: str = "gray") -> np.ndarray:
    index = np.round(np.clip(unit, 0, 1) * 255).astype(np.uint8)
    return COLORMAPS.get(colormap, COLORMAPS["gray"])[index]


def overlay_mask(base_unit: np.ndarray, mask: np.ndarray, colormap: str = "gray",
                 opacity: float = 1.0) -> np.ndarray:
    alpha = 0.55 * opacity
    rgb = to_rgb(base_unit, colormap).astype(np.float32)
    m = mask.astype(bool)
    rgb[m] = (1 - alpha) * rgb[m] + alpha * MASK_COLOR
    return rgb.astype(np.uint8)


def resample_to_square_pixels(image: np.ndarray, row_mm: float, col_mm: float) -> np.ndarray:
    """Stretch rows or columns so that one display pixel is square in millimetres."""
    if abs(row_mm - col_mm) / max(row_mm, col_mm) < 0.02:
        return image
    rows, cols = image.shape[:2]
    if row_mm > col_mm:
        size = (cols, max(1, round(rows * row_mm / col_mm)))
    else:
        size = (max(1, round(cols * col_mm / row_mm)), rows)
    mode = "RGB" if image.ndim == 3 else "L"
    return np.asarray(Image.fromarray(image, mode).resize(size, Image.Resampling.BILINEAR))


def png(pixels: np.ndarray) -> bytes:
    """Encode uint8 grey (H, W) or RGB (H, W, 3) pixels as PNG."""
    if pixels.dtype != np.uint8:
        pixels = np.round(np.clip(pixels, 0, 1) * 255).astype(np.uint8)
    buf = io.BytesIO()
    Image.fromarray(pixels, "RGB" if pixels.ndim == 3 else "L").save(buf, format="PNG",
                                                                      compress_level=1)
    return buf.getvalue()
