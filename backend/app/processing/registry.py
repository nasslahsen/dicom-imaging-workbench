"""The catalogue of slice algorithms and the chain runner.

Every algorithm declares its parameters (validated server-side and rendered as sliders
by the client) and the *domain* of its output, which decides how it is displayed:

* RAW      scanner units (HU…), drawn with the viewer's window/level
* UNIT     display intensities in [0, 1], drawn as they are
* DERIVED  gradients, spectra, responses, auto-scaled to their own range
* MASK     boolean segmentation, overlaid on the windowed original
"""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field, replace
from enum import StrEnum
from typing import Any

import numpy as np

from app.core import render
from app.processing import (
    compression,
    contrast,
    edges,
    filters,
    frequency,
    morphology,
    noise,
    threshold,
)
from app.processing.selection import Selection, rasterize


class Domain(StrEnum):
    RAW = "raw"
    UNIT = "unit"
    DERIVED = "derived"
    MASK = "mask"


@dataclass(frozen=True)
class Param:
    key: str
    default: float
    min: float
    max: float
    step: float
    unit: str = ""

    @property
    def integer(self) -> bool:
        return float(self.step).is_integer() and float(self.default).is_integer()


@dataclass
class Output:
    image: np.ndarray
    domain: Domain
    symmetric: bool = False  # signed derived map: zero is mid-grey
    steps: list[tuple[str, np.ndarray]] = field(default_factory=list)
    extras: dict[str, Any] = field(default_factory=dict)
    opacity: float = 1.0  # of a mask drawn over the original


@dataclass(frozen=True)
class Context:
    window: tuple[float, float]  # (level, width) used to reach display units
    pixel_mm: tuple[float, float]  # (row, column) spacing of the slice


Apply = Callable[[np.ndarray, Domain, Mapping[str, float], Context], Output]


@dataclass(frozen=True)
class Algorithm:
    id: str
    category: str
    apply: Apply
    params: tuple[Param, ...] = ()
    library: bool = False  # True when the core computation is delegated to SciPy/scikit-image
    uses_window: bool = False  # result depends on the viewer's window (contrast operators)

    def validate(self, raw: Mapping[str, Any]) -> dict[str, float]:
        unknown = set(raw) - {p.key for p in self.params}
        if unknown:
            raise ValueError(f"{self.id}: unknown parameter(s) {sorted(unknown)}")
        values: dict[str, float] = {}
        for p in self.params:
            value = float(raw.get(p.key, p.default))
            if not np.isfinite(value) or not p.min <= value <= p.max:
                raise ValueError(f"{self.id}.{p.key} must be within [{p.min}, {p.max}]")
            values[p.key] = round(value) if p.integer else value
        return values


def to_unit(image: np.ndarray, domain: Domain, ctx: Context) -> np.ndarray:
    """Bring any intermediate image to display intensities in [0, 1]."""
    if domain is Domain.RAW:
        return render.window(image, *ctx.window)
    if domain is Domain.DERIVED:
        return render.autoscale(image)
    return np.clip(image.astype(np.float32), 0, 1)


def _same(domain: Domain) -> Domain:
    """Domain of an intensity-preserving operator's output (a mask becomes grey levels)."""
    return Domain.UNIT if domain is Domain.MASK else domain


# ── Adapters: (image, domain, params, context) → Output ─────────────────────────────


def _noise(fn: Callable[..., np.ndarray], key: str) -> Apply:
    return lambda img, d, p, c: Output(fn(img, p[key]), _same(d))


def _gaussian(img: np.ndarray, d: Domain, p: Mapping[str, float], c: Context) -> Output:
    out, kernel = filters.gaussian(img, p["sigma"])
    return Output(out, _same(d), extras={"kernel": kernel.round(4).tolist()})


def _fft(band: frequency.Band) -> Apply:
    def run(img: np.ndarray, d: Domain, p: Mapping[str, float], c: Context) -> Output:
        if band == "bandpass":
            low, high = p["low"], max(p["high"], p["low"] + 0.01)
        else:  # a single cutoff is the upper edge of a low-pass, the lower edge of a high-pass
            low = high = p["cutoff"]
        out, steps = frequency.fft_filter(img, band, low, high, int(p["order"]))
        if band == "lowpass":
            return Output(out, _same(d), steps=steps)
        return Output(out, Domain.DERIVED, symmetric=True, steps=steps)

    return run


def _contrast(fn: Callable[..., np.ndarray], *keys: str) -> Apply:
    return lambda img, d, p, c: Output(fn(to_unit(img, d, c), *(p[k] for k in keys)), Domain.UNIT)


def _mask_extras(mask: np.ndarray, c: Context, value: float | None, d: Domain) -> dict[str, Any]:
    extras: dict[str, Any] = {
        "area_fraction": float(mask.mean()),
        "area_mm2": float(mask.sum() * c.pixel_mm[0] * c.pixel_mm[1]),
    }
    if value is not None:
        extras["threshold"] = value
        extras["threshold_units"] = "raw" if d is Domain.RAW else "unit"
    return extras


def _threshold_otsu(img: np.ndarray, d: Domain, p: Mapping[str, float], c: Context) -> Output:
    mask, t = threshold.otsu(img)
    return Output(mask, Domain.MASK, extras=_mask_extras(mask, c, t, d))


def _threshold_percentile(img: np.ndarray, d: Domain, p: Mapping[str, float], c: Context
                          ) -> Output:
    mask, t = threshold.percentile(img, p["percentile"])
    return Output(mask, Domain.MASK, extras=_mask_extras(mask, c, t, d))


def _threshold_adaptive(img: np.ndarray, d: Domain, p: Mapping[str, float], c: Context
                        ) -> Output:
    mask = threshold.adaptive(img, int(p["block"]), p["offset_pct"])
    return Output(mask, Domain.MASK, extras=_mask_extras(mask, c, None, d))


def _gradient(operator: str) -> Apply:
    def run(img: np.ndarray, d: Domain, p: Mapping[str, float], c: Context) -> Output:
        magnitude, steps = edges.gradient_magnitude(img, operator)
        return Output(magnitude, Domain.DERIVED, steps=steps)

    return run


def _marr_hildreth(img: np.ndarray, d: Domain, p: Mapping[str, float], c: Context) -> Output:
    mask, steps = edges.marr_hildreth(img, p["sigma"], p["threshold_pct"])
    return Output(mask, Domain.DERIVED, steps=steps, extras={"edge_fraction": float(mask.mean())})


def _canny(img: np.ndarray, d: Domain, p: Mapping[str, float], c: Context) -> Output:
    mask, steps = edges.canny(img, p["sigma"], p["low_pct"], p["high_pct"])
    return Output(mask, Domain.DERIVED, steps=steps, extras={"edge_fraction": float(mask.mean())})


def _morphology(op: morphology.Operation) -> Apply:
    def run(img: np.ndarray, d: Domain, p: Mapping[str, float], c: Context) -> Output:
        out = morphology.morphology(img, op, int(p["radius"]))
        extras = {"kernel": morphology.disk(int(p["radius"])).astype(int).tolist()}
        if op == "gradient":
            return Output(out, Domain.DERIVED, extras=extras)
        if d is Domain.MASK:  # binary morphology: report the cleaned mask's area
            mask = out > 0.5
            return Output(mask, d, extras={**extras, **_mask_extras(mask, c, None, d)})
        return Output(out, d, extras=extras)

    return run


def _svd(img: np.ndarray, d: Domain, p: Mapping[str, float], c: Context) -> Output:
    out, extras = compression.svd(img, int(p["rank"]))
    return Output(out, _same(d), extras=extras)


def _jpeg(img: np.ndarray, d: Domain, p: Mapping[str, float], c: Context) -> Output:
    out, extras, steps = compression.jpeg_dct(img, p["quality"])
    return Output(out, _same(d), steps=steps, extras=extras)


def _haar(img: np.ndarray, d: Domain, p: Mapping[str, float], c: Context) -> Output:
    out, extras, steps = compression.haar_wavelet(img, int(p["levels"]), p["keep_pct"])
    return Output(out, _same(d), steps=steps, extras=extras)


def _order() -> Param:
    return Param("order", 0, 0, 8, 1)


ALGORITHMS: dict[str, Algorithm] = {a.id: a for a in [
    # Noise
    Algorithm("gaussian_noise", "noise", _noise(noise.gaussian, "sigma_pct"),
              (Param("sigma_pct", 4, 0.5, 25, 0.5, "%"),)),
    Algorithm("salt_pepper", "noise", _noise(noise.salt_and_pepper, "density"),
              (Param("density", 0.03, 0.002, 0.3, 0.002),)),
    Algorithm("poisson_noise", "noise", _noise(noise.poisson, "peak_counts"),
              (Param("peak_counts", 100, 5, 2000, 5),)),
    Algorithm("speckle_noise", "noise", _noise(noise.speckle, "variance"),
              (Param("variance", 0.05, 0.005, 0.5, 0.005),)),
    Algorithm("uniform_noise", "noise", _noise(noise.uniform, "amplitude_pct"),
              (Param("amplitude_pct", 6, 0.5, 30, 0.5, "%"),)),
    # Spatial filtering
    Algorithm("gaussian", "filtering", _gaussian, (Param("sigma", 1.5, 0.3, 6, 0.1, "px"),)),
    Algorithm("median", "filtering", lambda i, d, p, c: Output(filters.median(i, int(p["size"])),
                                                                _same(d)),
              (Param("size", 3, 3, 11, 2, "px"),), library=True),
    Algorithm("bilateral", "filtering",
              lambda i, d, p, c: Output(
                  filters.bilateral(i, p["sigma_spatial"], p["sigma_range_pct"]), _same(d)),
              (Param("sigma_spatial", 2, 0.5, 4, 0.5, "px"),
               Param("sigma_range_pct", 15, 1, 60, 1, "%"))),
    Algorithm("perona_malik", "filtering",
              lambda i, d, p, c: Output(
                  filters.perona_malik(i, int(p["iterations"]), p["kappa_pct"], p["step"]),
                  _same(d)),
              (Param("iterations", 15, 1, 60, 1), Param("kappa_pct", 10, 1, 40, 0.5, "%"),
               Param("step", 0.2, 0.05, 0.25, 0.01))),
    # Frequency domain (cutoffs as a fraction of the Nyquist frequency)
    Algorithm("fft_lowpass", "frequency", _fft("lowpass"),
              (Param("cutoff", 0.25, 0.02, 1, 0.01), _order())),
    Algorithm("fft_highpass", "frequency", _fft("highpass"),
              (Param("cutoff", 0.08, 0.01, 0.9, 0.01), _order())),
    Algorithm("fft_bandpass", "frequency", _fft("bandpass"),
              (Param("low", 0.05, 0.01, 0.8, 0.01), Param("high", 0.35, 0.05, 1, 0.01), _order())),
    Algorithm("fft_spectrum", "frequency",
              lambda i, d, p, c: Output(frequency.spectrum(i), Domain.DERIVED)),
    # Contrast (operates on display intensities)
    Algorithm("histogram_equalization", "contrast", _contrast(contrast.histogram_equalization),
              uses_window=True),
    Algorithm("clahe", "contrast", _contrast(contrast.clahe, "clip_limit", "grid"),
              (Param("clip_limit", 2.5, 1, 8, 0.5), Param("grid", 8, 2, 16, 1)), uses_window=True),
    Algorithm("gamma", "contrast", _contrast(contrast.gamma, "value"),
              (Param("value", 0.6, 0.2, 3, 0.05),), uses_window=True),
    Algorithm("stretch", "contrast", _contrast(contrast.stretch, "low_pct", "high_pct"),
              (Param("low_pct", 2, 0, 20, 0.5, "%"), Param("high_pct", 98, 80, 100, 0.5, "%")),
              uses_window=True),
    # Thresholding / segmentation
    Algorithm("otsu", "threshold", _threshold_otsu),
    Algorithm("adaptive_threshold", "threshold", _threshold_adaptive,
              (Param("block", 41, 11, 201, 10, "px"), Param("offset_pct", 2, -20, 20, 0.5, "%"))),
    Algorithm("percentile_threshold", "threshold", _threshold_percentile,
              (Param("percentile", 75, 1, 99, 1, "%"),)),
    # Edges
    Algorithm("sobel", "edges", _gradient("sobel")),
    Algorithm("prewitt", "edges", _gradient("prewitt")),
    Algorithm("marr_hildreth", "edges", _marr_hildreth,
              (Param("sigma", 2, 0.5, 6, 0.1, "px"), Param("threshold_pct", 8, 0, 60, 1, "%"))),
    Algorithm("canny", "edges", _canny,
              (Param("sigma", 1.5, 0.5, 5, 0.1, "px"), Param("low_pct", 8, 1, 60, 1, "%"),
               Param("high_pct", 20, 2, 95, 1, "%"))),
    # Morphology
    *[Algorithm(f"morph_{op}", "morphology", _morphology(op), (Param("radius", 2, 1, 10, 1, "px"),),
                library=True)
      for op in ("erosion", "dilation", "opening", "closing", "gradient")],
    # Compression
    Algorithm("svd", "compression", _svd, (Param("rank", 20, 1, 150, 1),)),
    Algorithm("jpeg_dct", "compression", _jpeg, (Param("quality", 25, 1, 100, 1),)),
    Algorithm("haar_wavelet", "compression", _haar,
              (Param("levels", 3, 1, 5, 1), Param("keep_pct", 5, 0.5, 50, 0.5, "%"))),
]}

MAX_CHAIN = 8


@dataclass(frozen=True)
class Step:
    algorithm: Algorithm
    params: dict[str, float]
    opacity: float = 1.0
    selection: Selection | None = None  # the step acts inside it only

    @property
    def partial(self) -> bool:
        return self.opacity < 1 or self.selection is not None


def parse_chain(chain: Sequence[Mapping[str, Any]]) -> list[Step]:
    if len(chain) > MAX_CHAIN:
        raise ValueError(f"a chain holds at most {MAX_CHAIN} steps")
    steps = []
    for item in chain:
        algorithm = ALGORITHMS.get(str(item.get("algorithm")))
        if algorithm is None:
            raise ValueError(f"unknown algorithm {item.get('algorithm')!r}")
        params = algorithm.validate(item.get("params") or {})
        steps.append(Step(algorithm, params, float(item.get("opacity", 1.0)),
                          item.get("selection")))
    return steps


def _blend(before: np.ndarray, domain: Domain, out: Output, step: Step,
           weight: np.ndarray | None, ctx: Context) -> Output:
    """Mix a step with what it was applied to, by its opacity and inside its selection.

    A mask stays a mask, cut to the selection. Intensities are mixed in scanner units when
    both images have them. Anything else is mixed as displayed.
    """
    extras = dict(out.extras)
    if weight is not None:
        inside = weight >= 0.5
        if out.domain is Domain.MASK:
            mask = out.image.astype(bool) & inside
            extras |= _mask_extras(mask, ctx, None, domain)
            extras["area_fraction"] = float(mask.sum() / max(int(inside.sum()), 1))
            return replace(out, image=mask, extras=extras, opacity=step.opacity)
        if "edge_fraction" in extras:
            edge = out.image.astype(bool) & inside
            extras["edge_fraction"] = float(edge.sum() / max(int(inside.sum()), 1))
    elif out.domain is Domain.MASK:
        return replace(out, opacity=step.opacity)

    alpha = np.float32(step.opacity) * (weight if weight is not None else np.float32(1))
    if domain is out.domain is Domain.RAW:
        base, top = before, out.image
    else:
        base = to_unit(before, domain, ctx)
        top = (render.autoscale(out.image, symmetric=True) if out.symmetric
               else to_unit(out.image, out.domain, ctx))
    target = Domain.RAW if domain is out.domain is Domain.RAW else Domain.UNIT
    mixed = (base + alpha * (top - base)).astype(np.float32)
    return replace(out, image=mixed, domain=target, symmetric=False, extras=extras)


def run_chain(image: np.ndarray, steps: list[Step], ctx: Context) -> list[Output]:
    """Apply the steps in order, starting from the raw slice; return every output."""
    outputs: list[Output] = []
    current, domain = image.astype(np.float32), Domain.RAW
    for step in steps:
        out = step.algorithm.apply(current, domain, step.params, ctx)
        if step.partial:
            weight = rasterize(step.selection, image) if step.selection else None
            out = _blend(current, domain, out, step, weight, ctx)
        outputs.append(out)
        current, domain = out.image.astype(np.float32), out.domain
    return outputs
