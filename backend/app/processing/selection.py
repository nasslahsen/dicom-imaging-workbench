"""Selections drawn on a slice: rectangle, ellipse, lasso, and region growing.

Points are fractions of the image width and height, so a selection does not depend on
how the slice is resampled for display.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal, get_args

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

Shape = Literal["rectangle", "ellipse", "lasso", "grow"]
SHAPES: tuple[Shape, ...] = get_args(Shape)
MAX_OUTLINES = 200


@dataclass(frozen=True)
class Selection:
    """Two opposite corners (rectangle, ellipse), a closed line (lasso) or a seed (grow)."""

    shape: Shape
    points: tuple[tuple[float, float], ...]
    tolerance: float = 0.1  # grow: accepted difference, as a fraction of the slice's range
    feather: float = 0.0  # soft edge: Gaussian σ in pixels
    inverted: bool = False

    def __post_init__(self) -> None:
        needed = {"rectangle": 2, "ellipse": 2, "lasso": 3, "grow": 1}[self.shape]
        if len(self.points) < needed:
            raise ValueError(f"a {self.shape} selection needs at least {needed} point(s)")


def _grow(image: np.ndarray, seed: tuple[float, float], tolerance: float) -> np.ndarray:
    """Pixels connected to the seed whose lightly smoothed intensity is close to the seed's."""
    rows, cols = image.shape
    r = int(np.clip(seed[1] * rows, 0, rows - 1))
    c = int(np.clip(seed[0] * cols, 0, cols - 1))
    lo, hi = np.percentile(image, [1, 99])
    smooth = ndimage.gaussian_filter(image.astype(np.float32), 0.8)
    labels, _ = ndimage.label(np.abs(smooth - smooth[r, c]) <= tolerance * max(hi - lo, 1e-6))
    return np.asarray(labels == labels[r, c])


def rasterize(selection: Selection, image: np.ndarray) -> np.ndarray:
    """Weight of every pixel in [0, 1]; `image` is the untouched slice."""
    rows, cols = image.shape
    if selection.shape == "grow":
        inside = _grow(image, selection.points[0], selection.tolerance)
    elif selection.shape == "lasso":
        canvas = Image.new("1", (cols, rows))
        # PIL puts integer coordinates at pixel centres.
        outline = [(x * cols - 0.5, y * rows - 0.5) for x, y in selection.points]
        ImageDraw.Draw(canvas).polygon(outline, fill=1)
        inside = np.asarray(canvas)
    else:
        (x0, y0), (x1, y1) = selection.points[:2]
        x = (np.arange(cols) + 0.5) / cols
        y = ((np.arange(rows) + 0.5) / rows)[:, None]
        u = np.abs(x - (x0 + x1) / 2) / max(abs(x1 - x0) / 2, 1e-9)
        v = np.abs(y - (y0 + y1) / 2) / max(abs(y1 - y0) / 2, 1e-9)
        inside = u**2 + v**2 <= 1 if selection.shape == "ellipse" else np.maximum(u, v) <= 1
    weight = inside.astype(np.float32)
    if selection.inverted:
        weight = 1 - weight
    if selection.feather > 0:
        weight = ndimage.gaussian_filter(weight, selection.feather, mode="nearest")
    return weight


def _outlines(weight: np.ndarray) -> list[list[list[float]]]:
    """Closed contours of the selection, longest first, as (x, y) fractions."""
    rows, cols = weight.shape
    from skimage import measure  # loaded on first use: slow to import

    contours = measure.find_contours(np.pad(weight, 1), 0.5)
    contours.sort(key=len, reverse=True)
    size = np.array([cols, rows])
    lines = [measure.approximate_polygon(c, 0.4) for c in contours[:MAX_OUTLINES]]
    # -1 for the padding, +0.5 from pixel centres to pixel corners.
    return [((line[:, ::-1] - 0.5) / size).round(5).tolist() for line in lines]


def region(selection: Selection, image: np.ndarray, pixel_mm: tuple[float, float]
           ) -> dict[str, Any]:
    """Outline and intensity statistics of a selection, in the units of the slice."""
    weight = rasterize(selection, image)
    values = image[weight >= 0.5]
    stats = None
    if values.size:
        stats = {
            "pixels": int(values.size),
            "area_mm2": round(values.size * pixel_mm[0] * pixel_mm[1], 2),
            "mean": round(float(values.mean()), 2),
            "sd": round(float(values.std()), 2),
            "median": round(float(np.median(values)), 2),
            "min": round(float(values.min()), 2),
            "max": round(float(values.max()), 2),
        }
    return {"outlines": _outlines(weight), "stats": stats}
