"""Brain extraction from a T1-weighted head MRI, by intensity and mathematical morphology.

White matter is the largest compact bright tissue of the head: it is found first, then
the grey matter within reach of it is added. No atlas and no trained model is involved,
so the result is meant for display, not for volumetry.
"""

from __future__ import annotations

import numpy as np
from scipy import ndimage

from app.processing.threshold import otsu_threshold

Spacing = tuple[float, float, float]

BIAS_MM = 18.0  # scale of the coil shading
WHITE = (1.0, 1.55)  # intensity over the local mean of the tissue
GREY = (0.68, 1.7)
CORE_MM = 1.5  # erosion that detaches the white matter from the scalp
REACH_MM = 5.0  # farthest grey matter from the white core
VOLUME_CM3 = (600.0, 2000.0)  # outside this range something else was found
WORK_MM = 1.0


class BrainNotFound(ValueError):
    """The scan is not a T1-weighted volume of the whole head."""


def _largest(mask: np.ndarray) -> np.ndarray:
    labels, count = ndimage.label(mask)
    if not count:
        raise BrainNotFound("no brain found")
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    return labels == sizes.argmax()


def bias_field(image: np.ndarray, spacing: Spacing) -> tuple[np.ndarray, np.ndarray]:
    """Slow variation of the tissue intensity, and the tissue mask it was computed in."""
    tissue = image > 0.6 * otsu_threshold(image)
    if not tissue.any():
        raise BrainNotFound("no tissue found")
    clipped = np.clip(image, 0, np.percentile(image[tissue], 90))
    sigma = [BIAS_MM / s for s in spacing]
    weight = ndimage.gaussian_filter(tissue.astype(np.float32), sigma)
    field = ndimage.gaussian_filter(clipped * tissue, sigma) / np.maximum(weight, 1e-2)
    return np.maximum(field, 1e-3 * float(clipped.max())), tissue


def brain_mask(image: np.ndarray, spacing: Spacing) -> tuple[np.ndarray, np.ndarray]:
    """Mask of the brain and bias field, for a volume of about 1 mm voxels."""
    smooth = ndimage.gaussian_filter(image, [0.7 / s for s in spacing])
    field, tissue = bias_field(smooth, spacing)
    flat = np.where(tissue, smooth / field, 0)

    white = (flat > WHITE[0]) & (flat < WHITE[1])
    core = _largest(ndimage.distance_transform_edt(white, sampling=spacing) > CORE_MM)
    near = ndimage.distance_transform_edt(~core, sampling=spacing) < REACH_MM
    grey = near & (flat > GREY[0]) & (flat < GREY[1])
    # The opening takes away the vessels and the sheets of dura that touch the cortex.
    ball = ndimage.iterate_structure(ndimage.generate_binary_structure(3, 1), 2)
    mask = _largest(ndimage.binary_opening(grey, ball))

    volume = float(mask.sum() * np.prod(spacing)) / 1000
    if not VOLUME_CM3[0] < volume < VOLUME_CM3[1]:
        raise BrainNotFound(f"no brain found ({volume:.0f} cm³ of matching tissue)")
    return mask, field


def extract_brain(voxels: np.ndarray, spacing: Spacing) -> np.ndarray:
    """The brain alone, cropped, with the coil shading removed; 1 is the mean of the tissue."""
    factors = tuple(max(1, round(WORK_MM / s)) for s in spacing)
    size = [n // f for n, f in zip(voxels.shape, factors, strict=True)]
    trimmed = voxels[tuple(slice(0, n * f) for n, f in zip(size, factors, strict=True))]
    blocks = trimmed.reshape([v for n, f in zip(size, factors, strict=True) for v in (n, f)])
    step = (spacing[0] * factors[0], spacing[1] * factors[1], spacing[2] * factors[2])
    mask, field = brain_mask(blocks.mean(axis=(1, 3, 5), dtype=np.float32), step)

    margin = 3
    box = [slice(max(0, s.start - margin), min(n, s.stop + margin))
           for s, n in zip(ndimage.find_objects(mask.astype(np.uint8))[0], size, strict=True)]
    fine = tuple(slice(s.start * f, s.stop * f) for s, f in zip(box, factors, strict=True))
    # A soft edge avoids the staircase of the coarse mask.
    soft = ndimage.gaussian_filter(mask[tuple(box)].astype(np.float32), 0.6)

    def enlarge(a: np.ndarray) -> np.ndarray:
        return ndimage.zoom(a, factors, order=1, mode="nearest", grid_mode=True)

    edge = np.clip(enlarge(soft) * 2 - 0.4, 0, 1)
    return np.asarray(trimmed[fine] / enlarge(field[tuple(box)]) * edge, np.float32)
