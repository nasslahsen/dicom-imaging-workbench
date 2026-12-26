"""DICOM series → float32 volume with physical geometry.

The only module that touches pydicom pixel data. It handles single-frame series
and multi-frame (enhanced) objects, sorts slices along the slice normal, derives
the true slice spacing from `ImagePositionPatient`, and turns the images to the
usual reading orientation from `ImageOrientationPatient`.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

import numpy as np
import pydicom
from pydicom.dataset import Dataset
from pydicom.errors import InvalidDicomError


class SeriesError(ValueError):
    """Raised when files cannot be turned into a displayable volume."""


Plane = Literal["axial", "coronal", "sagittal"]

# Patient axes are 0 = left, 1 = posterior, 2 = superior (DICOM LPS). For each
# acquisition plane: the patient axis and direction of the slices, rows and columns
# in the usual reading orientation (patient's right, or front, on the left of the image).
READING: dict[Plane, tuple[tuple[int, int], tuple[int, int], tuple[int, int]]] = {
    "axial": ((2, 1), (1, 1), (0, 1)),
    "coronal": ((1, 1), (2, -1), (0, 1)),
    "sagittal": ((0, 1), (2, -1), (1, 1)),
}
# Projection radiographs: one image per view, not the slices of a volume.
RADIOGRAPHS = {"CR", "DX", "MG", "RF", "XA"}
PLANE_OF_NORMAL: dict[int, Plane] = {2: "axial", 1: "coronal", 0: "sagittal"}


@dataclass(frozen=True)
class Volume:
    voxels: np.ndarray  # (slices, rows, columns) int16 or float32, in modality units (HU for CT)
    spacing: tuple[float, float, float]  # (slice, row, column) in mm
    modality: str
    description: str
    body_part: str
    window: tuple[float, float]  # default (center, width)
    plane: Plane = "axial"  # plane in which the slices were acquired

    @property
    def volumetric(self) -> bool:
        """Whether the images are the slices of a volume, which can be reformatted."""
        return self.modality not in RADIOGRAPHS and self.shape[0] > 2

    @property
    def body(self) -> np.ndarray:
        """View of the voxels on patient axes: (superior, posterior, left)."""
        if self.plane == "coronal":
            return self.voxels.transpose(1, 0, 2)[::-1]
        if self.plane == "sagittal":
            return self.voxels.transpose(1, 2, 0)[::-1]
        return self.voxels

    @property
    def body_spacing(self) -> tuple[float, float, float]:
        ds, dr, dc = self.spacing
        return {"axial": (ds, dr, dc), "coronal": (dr, ds, dc),
                "sagittal": (dr, dc, ds)}[self.plane]

    @property
    def shape(self) -> tuple[int, int, int]:
        z, y, x = self.voxels.shape
        return z, y, x

    def slice(self, index: int) -> np.ndarray:
        return self.voxels[int(np.clip(index, 0, self.shape[0] - 1))].astype(np.float32)


def read_header(path: Path) -> Dataset | None:
    """Return the header of a DICOM image file, or None if it isn't one."""
    try:
        ds = pydicom.dcmread(path, stop_before_pixels=True)
    except (InvalidDicomError, OSError, AttributeError, ValueError):
        return None
    return ds if "PixelData" in ds or "Rows" in ds else None


def group_by_series(paths: Iterable[Path]) -> dict[str, list[Path]]:
    """Group DICOM image files by SeriesInstanceUID, ignoring non-image files."""
    groups: dict[str, list[Path]] = {}
    for path in paths:
        ds = read_header(path)
        if ds is None or "Rows" not in ds:
            continue
        groups.setdefault(str(ds.get("SeriesInstanceUID", "unknown")), []).append(path)
    return groups


def _first(value: object, default: float) -> float:
    if value is None or value == "":
        return default
    if isinstance(value, Sequence) and not isinstance(value, str):
        return float(value[0]) if len(value) else default
    return float(value)  # type: ignore[arg-type]


def _orientation(ds: Dataset) -> tuple[np.ndarray, np.ndarray]:
    """Directions in which the column index and the row index increase."""
    iop = ds.get("ImageOrientationPatient")
    shared = ds.get("SharedFunctionalGroupsSequence")
    if iop is None and shared and "PlaneOrientationSequence" in shared[0]:
        iop = shared[0].PlaneOrientationSequence[0].get("ImageOrientationPatient")
    if iop is None or len(iop) != 6:
        return np.array([1.0, 0.0, 0.0]), np.array([0.0, 1.0, 0.0])
    return np.array(iop[:3], float), np.array(iop[3:], float)


def _normal(ds: Dataset) -> np.ndarray:
    return np.cross(*_orientation(ds))


def _to_reading_orientation(
    voxels: np.ndarray, spacing: tuple[float, float, float], ds: Dataset
) -> tuple[np.ndarray, tuple[float, float, float], Plane]:
    """Permute and flip the axes so that slices read the usual way, without resampling."""
    along_columns, along_rows = _orientation(ds)
    directions = (np.cross(along_columns, along_rows), along_rows, along_columns)
    axes = [int(np.argmax(np.abs(d))) for d in directions]
    if len(set(axes)) != 3:  # tilted by about 45°: no plane is closest
        return voxels, spacing, "axial"
    plane = PLANE_OF_NORMAL[axes[0]]
    order = [axes.index(axis) for axis, _ in READING[plane]]
    flips = tuple(
        slice(None, None, 1 if directions[k][axis] * sign > 0 else -1)
        for k, (axis, sign) in zip(order, READING[plane], strict=True)
    )
    ds_, dr, dc = (spacing[k] for k in order)
    return voxels.transpose(order)[flips], (ds_, dr, dc), plane


def _frames_multiframe(ds: Dataset) -> tuple[np.ndarray, list[float] | None, float, float]:
    """Pixels, per-frame positions along the normal, and rescale of an enhanced object."""
    pixels = ds.pixel_array.astype(np.float32)
    if pixels.ndim == 2:
        pixels = pixels[None]
    slope = _first(ds.get("RescaleSlope"), 1.0)
    intercept = _first(ds.get("RescaleIntercept"), 0.0)
    positions: list[float] | None = None
    per_frame = ds.get("PerFrameFunctionalGroupsSequence")
    if per_frame:
        normal = _normal(ds)
        found = []
        for frame in per_frame:
            if "PlanePositionSequence" not in frame:
                break
            found.append(float(np.dot(frame.PlanePositionSequence[0].ImagePositionPatient, normal)))
            if "PixelValueTransformationSequence" in frame:
                t = frame.PixelValueTransformationSequence[0]
                slope, intercept = float(t.RescaleSlope), float(t.RescaleIntercept)
        if len(found) == pixels.shape[0]:
            positions = found
    return pixels * slope + intercept, positions, slope, intercept


def _pixel_spacing(ds: Dataset) -> tuple[float, float]:
    ps = ds.get("PixelSpacing") or ds.get("ImagerPixelSpacing")
    shared = ds.get("SharedFunctionalGroupsSequence")
    if ps is None and shared and "PixelMeasuresSequence" in shared[0]:
        ps = shared[0].PixelMeasuresSequence[0].get("PixelSpacing")
    if ps is None or len(ps) != 2:
        return 1.0, 1.0
    return float(ps[0]), float(ps[1])


def _slice_thickness(ds: Dataset) -> float:
    for key in ("SpacingBetweenSlices", "SliceThickness"):
        value = ds.get(key)
        if value:
            return float(value)
    return 1.0


def _default_window(ds: Dataset, voxels: np.ndarray) -> tuple[float, float]:
    lo, bright, hi = np.percentile(voxels[:: max(1, voxels.shape[0] // 16)], [1, 98, 99.5])
    if ds.get("Modality") in RADIOGRAPHS:  # headers often keep the full detector range
        return float((lo + hi) / 2), float(max(hi - lo, 1.0))
    center, width = ds.get("WindowCenter"), ds.get("WindowWidth")
    if center is not None and width is not None:
        c, w = _first(center, 0.0), _first(width, 0.0)
        top = c + w / 2
        # MR has no absolute units, and headers may keep the window of other scaling:
        # one that would show the tissue all white or all dark is ignored.
        if w > 1 and (ds.get("Modality") == "CT" or 0.6 * bright <= top <= 1.5 * hi):
            return c, w
    return float((lo + hi) / 2), float(max(hi - lo, 1.0))


def _compact(voxels: np.ndarray) -> np.ndarray:
    """Contiguous copy, as int16 when that loses nothing: half the memory."""
    if voxels.min() >= -32768 and voxels.max() <= 32767 and not np.any(voxels % 1):
        return np.ascontiguousarray(voxels, dtype=np.int16)
    return np.ascontiguousarray(voxels, dtype=np.float32)


def load_series(paths: Sequence[Path]) -> Volume:
    """Load one series (all files must share a SeriesInstanceUID)."""
    if not paths:
        raise SeriesError("no DICOM image files")
    datasets = [pydicom.dcmread(p) for p in paths]
    ref = datasets[0]
    shapes = {(int(d.Rows), int(d.Columns)) for d in datasets}
    if len(shapes) != 1:
        raise SeriesError(f"slices have different sizes: {sorted(shapes)}")

    window_source = ref
    if len(datasets) == 1 and int(ref.get("NumberOfFrames", 1)) > 1:
        voxels, positions, _, _ = _frames_multiframe(ref)
        order = np.argsort(positions) if positions else np.arange(voxels.shape[0])
        voxels = voxels[order]
        steps = np.diff(np.sort(positions)) if positions else np.array([])
    else:
        normal = _normal(ref)
        frames, keys = [], []
        for i, ds in enumerate(datasets):
            arr = ds.pixel_array.astype(np.float32)
            if arr.ndim != 2:
                raise SeriesError("mixed multi-frame and single-frame files in one series")
            if ds.get("PhotometricInterpretation") == "MONOCHROME1":  # dense shown dark
                arr = arr.max() - arr
            slope = _first(ds.get("RescaleSlope"), 1.0)
            frames.append(arr * slope + _first(ds.get("RescaleIntercept"), 0.0))
            ipp = ds.get("ImagePositionPatient")
            if ipp is not None:
                keys.append(float(np.dot(np.asarray(ipp, float), normal)))
            else:
                keys.append(float(ds.get("InstanceNumber") or i))
        order = np.argsort(keys)
        voxels = np.stack([frames[i] for i in order])
        # Scanners may store a window per slice; the middle one suits the series best.
        window_source = datasets[int(order[len(order) // 2])]
        steps = np.diff(np.sort(keys))

    steps = steps[steps > 1e-3]
    dz = float(np.median(steps)) if steps.size else _slice_thickness(ref)
    dy, dx = _pixel_spacing(ref)
    voxels, spacing, plane = _to_reading_orientation(voxels, (dz, dy, dx), ref)
    return Volume(
        voxels=_compact(voxels),
        spacing=spacing,
        modality=str(ref.get("Modality", "OT")),
        description=str(ref.get("SeriesDescription", "")).strip(),
        body_part=str(ref.get("BodyPartExamined", "")).strip(),
        window=_default_window(window_source, voxels),
        plane=plane,
    )
