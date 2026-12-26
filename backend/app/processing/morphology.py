"""Grey-level mathematical morphology with a disk structuring element.

On a mask (after thresholding) the same operators act as binary morphology.
"""

from __future__ import annotations

from typing import Literal

import numpy as np
from scipy import ndimage

from app.processing.common import as_float

Operation = Literal["erosion", "dilation", "opening", "closing", "gradient"]


def disk(radius: int) -> np.ndarray:
    """B = {(y, x) : y² + x² ≤ r²}."""
    r = max(1, int(radius))
    y, x = np.ogrid[-r : r + 1, -r : r + 1]
    return x * x + y * y <= r * r


def morphology(image: np.ndarray, operation: Operation, radius: int) -> np.ndarray:
    """ε_B (min over B), δ_B (max over B), opening δ∘ε, closing ε∘δ, gradient δ − ε."""
    img = as_float(image)
    se = disk(radius)

    def erode(a: np.ndarray) -> np.ndarray:
        return ndimage.grey_erosion(a, footprint=se, mode="reflect")

    def dilate(a: np.ndarray) -> np.ndarray:
        return ndimage.grey_dilation(a, footprint=se, mode="reflect")

    if operation == "erosion":
        return erode(img)
    if operation == "dilation":
        return dilate(img)
    if operation == "opening":
        return dilate(erode(img))
    if operation == "closing":
        return erode(dilate(img))
    return dilate(img) - erode(img)
