"""Operations on the whole (Z, Y, X) volume: reformats, projections and surfaces.

Axes follow the patient: 0 = towards the head, 1 = towards the back, 2 = towards the
left (`Volume.body`). Reformatted views put the first plane at the bottom, so that
superior is up.
"""

from __future__ import annotations

from typing import Literal

import numpy as np
from scipy import ndimage

from app.processing.threshold import otsu_threshold

Plane = Literal["axial", "coronal", "sagittal"]
Projection = Literal["mip", "minip", "mean"]

PLANE_AXIS: dict[Plane, int] = {"axial": 0, "coronal": 1, "sagittal": 2}


def plane_pixel_mm(spacing: tuple[float, float, float], plane: Plane) -> tuple[float, float]:
    """(row, column) pixel size of a reformatted plane."""
    dz, dy, dx = spacing
    return {"axial": (dy, dx), "coronal": (dz, dx), "sagittal": (dz, dy)}[plane]


def reformat(voxels: np.ndarray, plane: Plane, index: int) -> np.ndarray:
    """One orthogonal plane through the volume."""
    axis = PLANE_AXIS[plane]
    index = int(np.clip(index, 0, voxels.shape[axis] - 1))
    image = np.take(voxels, index, axis=axis).astype(np.float32)
    return image if plane == "axial" else image[::-1]


def project(voxels: np.ndarray, plane: Plane, method: Projection,
            center: int | None = None, slab: int | None = None) -> np.ndarray:
    """Intensity projection perpendicular to `plane`.

    With `slab`, only `slab` planes centred on `center` are projected (thick-slab
    MIP/MinIP/MeanIP, as used clinically); otherwise the whole volume is.
    """
    axis = PLANE_AXIS[plane]
    n = voxels.shape[axis]
    if slab is not None and center is not None:
        half = max(1, int(slab)) // 2
        lo = int(np.clip(center - half, 0, n - 1))
        hi = int(np.clip(center + half + 1, lo + 1, n))
        voxels = np.take(voxels, np.arange(lo, hi), axis=axis)
    if method == "mip":
        image = voxels.max(axis=axis)
    elif method == "minip":
        image = voxels.min(axis=axis)
    else:
        image = voxels.mean(axis=axis, dtype=np.float32)
    image = image.astype(np.float32)
    return image if plane == "axial" else image[::-1]


def reduction(shape: tuple[int, ...], spacing: tuple[float, float, float], max_voxels: float
              ) -> tuple[int, int, int]:
    """Integer factors that bring a volume under `max_voxels`, finest axis first."""
    factors = [1, 1, 1]
    while np.prod([n // f for n, f in zip(shape, factors, strict=True)]) > max_voxels:
        factors[int(np.argmin([sp * f for sp, f in zip(spacing, factors, strict=True)]))] += 1
    return factors[0], factors[1], factors[2]


def reduce(voxels: np.ndarray, factors: tuple[int, int, int]) -> np.ndarray:
    """Averages blocks of `factors` voxels."""
    if max(factors) == 1:
        return voxels.astype(np.float32)
    trimmed = voxels[tuple(slice(0, n // f * f) for n, f in zip(voxels.shape, factors,
                                                                strict=True))]
    z, y, x = (n // f for n, f in zip(trimmed.shape, factors, strict=True))
    blocks = trimmed.reshape(z, factors[0], y, factors[1], x, factors[2])
    return blocks.mean(axis=(1, 3, 5), dtype=np.float32)


MASK_VOXELS = 3e6  # enough to tell the patient from what surrounds them


def _patient(solid: np.ndarray, opening: int, dilation: int, smallest: float) -> np.ndarray:
    """Large pieces of a mask, with the holes filled plane by plane.

    The opening cuts thin contacts, and the dilation gives back the skin it removed.
    Pieces smaller than `smallest` times the largest one are left out.
    """
    if opening:
        solid = ndimage.binary_opening(solid, iterations=opening)
    labels, _ = ndimage.label(solid)
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    keep = (sizes > 0) & (sizes >= sizes.max() * smallest)
    body = ndimage.binary_dilation(keep[labels], iterations=dilation)
    return np.stack([ndimage.binary_fill_holes(plane) for plane in body])


def without_surroundings(voxels: np.ndarray, spacing: tuple[float, float, float], ct: bool
                         ) -> np.ndarray:
    """The patient alone: the couch of a CT, or the noise around an MR, is emptied.

    The mask is found on a coarse volume. Air inside the patient (lungs, bowel) is kept.
    """
    factors = reduction(voxels.shape, spacing, MASK_VOXELS)
    coarse = reduce(voxels, factors)
    if ct:
        inside = _patient(coarse > -400, opening=2, dilation=1, smallest=1 / 3)
    else:
        smooth = ndimage.gaussian_filter(coarse, 0.8)
        inside = _patient(smooth > 0.5 * otsu_threshold(smooth), opening=0, dilation=1,
                          smallest=0.1)
    if not inside.any():
        return voxels
    for axis, (factor, n) in enumerate(zip(factors, voxels.shape, strict=True)):
        index = np.minimum(np.arange(n) // factor, inside.shape[axis] - 1)
        inside = inside.take(index, axis=axis)
    return np.where(inside, voxels, np.float32(-1000 if ct else 0))


CT_RANGE = (-1000.0, 1500.0)


def texture(voxels: np.ndarray, spacing: tuple[float, float, float], ct: bool, top: float,
            isolate: bool = True, max_voxels: float = 30e6
            ) -> tuple[np.ndarray, tuple[float, float, float]]:
    """Volume prepared for ray casting on the graphics card, and its spacing.

    Values are scaled to 0…1: `CT_RANGE` in HU for CT, 0 to `top` otherwise. Half floats
    keep steps of about 1 HU, so that gradients stay smooth.
    """
    factors = reduction(voxels.shape, spacing, max_voxels)
    small = reduce(voxels, factors)
    dz, dy, dx = (sp * f for sp, f in zip(spacing, factors, strict=True))
    if isolate:
        small = without_surroundings(small, (dz, dy, dx), ct)
    lo, hi = CT_RANGE if ct else (0.0, max(top, 1e-6))
    return np.clip((small - lo) / (hi - lo), 0, 1).astype(np.float16), (dz, dy, dx)


def surface(voxels: np.ndarray, spacing: tuple[float, float, float], level: float,
            max_voxels: float = 16e6, max_triangles: float = 1.5e6, min_mm3: float = 150
            ) -> tuple[np.ndarray, np.ndarray]:
    """Iso-surface at `level` with marching cubes (Lorensen & Cline, 1987).

    The volume is averaged down to at most `max_voxels`, finest axis first, and lightly
    smoothed. A mesh over `max_triangles` is computed again on a coarser volume. Isolated
    specks smaller than `min_mm3` are left out. Returns vertices in mm (x, y, z order,
    centred on the origin) and triangle indices.
    """
    factors = reduction(voxels.shape, spacing, max_voxels)
    small = ndimage.gaussian_filter(reduce(voxels, factors), sigma=0.6)
    step = tuple(sp * f for sp, f in zip(spacing, factors, strict=True))
    lo, hi = float(small.min()), float(small.max())
    level = float(np.clip(level, lo + 1e-3 * (hi - lo), hi - 1e-3 * (hi - lo)))

    labels, _ = ndimage.label(small > level)
    sizes = np.bincount(labels.ravel()) * float(np.prod(step))
    specks = sizes < min_mm3
    specks[0] = False  # the background
    if not specks[1:].all():
        small[specks[labels]] = lo

    from skimage.measure import marching_cubes  # loaded on first use: slow to import

    verts, faces, _, _ = marching_cubes(small, level=level, spacing=step)
    if len(faces) > max_triangles:
        return surface(voxels, spacing, level, small.size / 2, max_triangles, min_mm3)
    verts = verts[:, ::-1]  # (z, y, x) → (x, y, z)
    verts -= (verts.min(axis=0) + verts.max(axis=0)) / 2
    return verts.astype(np.float32), faces.astype(np.uint32)
