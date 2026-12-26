"""Use cases behind the HTTP API: render, process, reformat, project, mesh.

Chains are recomputed from the raw slice for every (slice, chain) pair and cached,
so scrolling or changing the window never shows a stale result. When no step
depends on the window, a window/level change only re-renders the cached output.
"""

from __future__ import annotations

import base64
import json
import time
from dataclasses import astuple, dataclass
from typing import Any, Literal

import numpy as np

from app.core import render
from app.core.config import settings
from app.core.studies import LRU, store
from app.processing import metrics
from app.processing import volume as vol
from app.processing.brain import extract_brain
from app.processing.registry import Context, Domain, Output, Step, run_chain, to_unit
from app.processing.selection import Selection, region

HIST_BINS = 128


@dataclass(frozen=True)
class Display:
    level: float
    width: float
    colormap: str = "gray"


def _data_url(pixels: np.ndarray) -> str:
    return "data:image/png;base64," + base64.b64encode(render.png(pixels)).decode()


def _square(pixels: np.ndarray, pixel_mm: tuple[float, float]) -> np.ndarray:
    return render.resample_to_square_pixels(pixels, *pixel_mm)


def slice_png(study_id: str, index: int, display: Display) -> bytes:
    volume = store.volume(study_id)
    unit = render.window(volume.slice(index), display.level, display.width)
    return render.png(_square(render.to_rgb(unit, display.colormap), volume.spacing[1:]))


# ── processing ───────────────────────────────────────────────────────────────

_results: LRU[str, tuple[np.ndarray, list[Output]]] = LRU(settings.result_cache_size)


def _chain_key(study_id: str, index: int, steps: list[Step], display: Display) -> str:
    key: dict[str, Any] = {
        "study": study_id, "slice": index,
        "chain": [(s.algorithm.id, sorted(s.params.items()), s.opacity,
                   s.selection and astuple(s.selection)) for s in steps],
    }
    if any(s.algorithm.uses_window or s.partial for s in steps):
        key["window"] = (display.level, display.width)
    return json.dumps(key)


def _comparable(original: np.ndarray, out: Output, display: Display
                ) -> tuple[np.ndarray, np.ndarray, float] | None:
    """Reference, test and dynamic range for PSNR/SSIM, when the domains allow it."""
    if out.domain is Domain.RAW:
        return original, out.image, float(original.max() - original.min()) or 1.0
    if out.domain is Domain.UNIT:
        return render.window(original, display.level, display.width), out.image, 1.0
    return None


def _quality(original: np.ndarray, out: Output, display: Display) -> dict[str, float] | None:
    pair = _comparable(original, out, display)
    if pair is None:
        return None
    ref, test, data_range = pair
    value = metrics.psnr(ref, test, data_range)
    return {
        "psnr": round(value, 2) if np.isfinite(value) else None,  # type: ignore[dict-item]
        "ssim": round(metrics.ssim(ref, test, data_range), 4),
    }


def _histogram(unit: np.ndarray) -> list[float]:
    counts, _ = np.histogram(unit, bins=HIST_BINS, range=(0, 1))
    return (counts / max(int(counts.sum()), 1)).round(5).tolist()


def _render_output(original: np.ndarray, out: Output, display: Display) -> np.ndarray:
    if out.domain is Domain.MASK:
        base = render.window(original, display.level, display.width)
        return render.overlay_mask(base, out.image, display.colormap, out.opacity)
    if out.domain is Domain.RAW:
        unit = render.window(out.image, display.level, display.width)
    elif out.domain is Domain.UNIT:
        unit = out.image
    else:
        unit = render.autoscale(out.image, symmetric=out.symmetric)
    return render.to_rgb(unit, display.colormap)


def _step_image(name: str, image: np.ndarray) -> np.ndarray:
    if name == "transfer_function":
        return render.to_rgb(np.clip(image, 0, 1))
    symmetric = name in {"gx", "gy", "log_response"}
    return render.to_rgb(render.autoscale(image, symmetric=symmetric))


def process_slice(study_id: str, index: int, steps: list[Step], display: Display
                  ) -> dict[str, Any]:
    started = time.perf_counter()
    volume = store.volume(study_id)
    index = int(np.clip(index, 0, volume.shape[0] - 1))
    pixel_mm = (volume.spacing[1], volume.spacing[2])
    ctx = Context(window=(display.level, display.width), pixel_mm=pixel_mm)

    def compute() -> tuple[np.ndarray, list[Output]]:
        original = volume.slice(index)
        return original, run_chain(original, steps, ctx)

    original, outputs = _results.get_or_create(_chain_key(study_id, index, steps, display),
                                               compute)
    final = outputs[-1] if outputs else Output(original, Domain.RAW)

    original_unit = render.window(original, display.level, display.width)
    histogram: dict[str, Any] = {"before": _histogram(original_unit), "after": None,
                                 "marker": None}
    if final.domain in (Domain.RAW, Domain.UNIT):
        histogram["after"] = _histogram(to_unit(final.image, final.domain, ctx))
    threshold = final.extras.get("threshold")
    if threshold is not None:
        position = (threshold if final.extras.get("threshold_units") == "unit"
                    else float(render.window(np.array(threshold), display.level, display.width)))
        histogram["marker"] = round(float(position), 4)

    return {
        "slice": index,
        "domain": final.domain.value,
        "image": _data_url(_square(_render_output(original, final, display), pixel_mm)),
        "quality": _quality(original, final, display),
        "trace": [
            {"algorithm": s.algorithm.id, "domain": o.domain.value,
             "quality": _quality(original, o, display)}
            for s, o in zip(steps, outputs, strict=True)
        ],
        "extras": final.extras,
        "steps": [{"name": n, "image": _data_url(_square(_step_image(n, a), pixel_mm))}
                  for n, a in final.steps],
        "histogram": histogram,
        "elapsed_ms": round((time.perf_counter() - started) * 1000, 1),
    }


def region_stats(study_id: str, index: int, selection: Selection) -> dict[str, Any]:
    """Outline and statistics of a selection on the untouched slice."""
    volume = store.volume(study_id)
    return region(selection, volume.slice(index), (volume.spacing[1], volume.spacing[2]))


# ── volume views ─────────────────────────────────────────────────────────────


def plane_png(study_id: str, plane: vol.Plane, index: int, display: Display) -> bytes:
    volume = store.volume(study_id)
    image = vol.reformat(volume.body, plane, index)
    unit = render.window(image, display.level, display.width)
    pixel_mm = vol.plane_pixel_mm(volume.body_spacing, plane)
    return render.png(_square(render.to_rgb(unit, display.colormap), pixel_mm))


def projection_png(study_id: str, plane: vol.Plane, method: vol.Projection,
                   center: int | None, slab_mm: float | None, display: Display) -> bytes:
    volume = store.volume(study_id)
    slab = None
    if slab_mm is not None:
        axis_mm = volume.body_spacing[vol.PLANE_AXIS[plane]]
        slab = max(1, round(slab_mm / axis_mm))
    image = vol.project(volume.body, plane, method, center, slab)
    unit = render.window(image, display.level, display.width)
    pixel_mm = vol.plane_pixel_mm(volume.body_spacing, plane)
    return render.png(_square(render.to_rgb(unit, display.colormap), pixel_mm))


_meshes: LRU[tuple[str, float], bytes] = LRU(8)


def surface_mesh(study_id: str, level: float) -> bytes:
    """Binary mesh: uint32 vertex count, uint32 triangle count, float32 xyz, uint32 indices."""

    def build() -> bytes:
        volume = store.volume(study_id)
        verts, faces = vol.surface(volume.body, volume.body_spacing, level)
        header = np.array([len(verts), len(faces)], np.uint32).tobytes()
        return header + verts.tobytes() + faces.tobytes()

    return _meshes.get_or_create((study_id, round(level, 1)), build)


_textures: LRU[tuple[str, str], bytes] = LRU(4)

Part = Literal["all", "brain"]
BRAIN_TOP = 1.7  # brain intensity over its local mean that is drawn as 1


def volume_texture(study_id: str, part: Part = "all") -> bytes:
    """Binary volume: 3 × uint32 shape, 3 × float32 spacing in mm, then the float16 voxels.

    Everything is in (superior, posterior, left) order.
    """

    def build() -> bytes:
        volume = store.volume(study_id)
        if part == "brain":
            brain = extract_brain(volume.body, volume.body_spacing)
            voxels, spacing = vol.texture(brain, volume.body_spacing, False, BRAIN_TOP,
                                          isolate=False)
        else:
            level, width = volume.window
            top = level + width / 2  # what the series window shows as white
            voxels, spacing = vol.texture(volume.body, volume.body_spacing,
                                          volume.modality == "CT", top)
        return (np.array(voxels.shape, np.uint32).tobytes()
                + np.array(spacing, np.float32).tobytes() + voxels.tobytes())

    return _textures.get_or_create((study_id, part), build)
