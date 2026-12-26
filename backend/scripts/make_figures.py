"""Methods figures for the README (docs/images/fig-*.png), from the bundled samples.

    cd backend && python -m scripts.make_figures

`make images` runs this together with the screenshots and the demo GIF.

Every panel is produced by the same code paths as the app (`app.core.service`), so the
figures are reproducible evidence of what the algorithms do, not illustrations.
"""

from __future__ import annotations

import base64
import io
from typing import Any

from PIL import Image, ImageDraw, ImageFont

from app.core import service
from app.core.config import REPO_ROOT
from app.core.studies import store
from app.processing.registry import parse_chain

OUT = REPO_ROOT / "docs" / "images"
TILE = 360
PAD = 12
LABEL_H = 44
BG = (255, 255, 255)
INK = (18, 18, 22)
MUTED = (95, 95, 105)


def _font(size: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    for name in ("DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def _decode(data_url_or_png: str | bytes) -> Image.Image:
    raw = (base64.b64decode(data_url_or_png.split(",", 1)[1])
           if isinstance(data_url_or_png, str) else data_url_or_png)
    return Image.open(io.BytesIO(raw)).convert("RGB")


def _crop(image: Image.Image, box: tuple[float, float, float, float] | None) -> Image.Image:
    if box is None:
        return image
    w, h = image.size
    return image.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))


def _strip(panels: list[tuple[Image.Image, str, str]], name: str) -> None:
    """Save panels side by side, each with a title and a metrics line."""
    title, detail = _font(17), _font(14)
    width = len(panels) * (TILE + PAD) + PAD
    sheet = Image.new("RGB", (width, TILE + LABEL_H + 2 * PAD), BG)
    draw = ImageDraw.Draw(sheet)
    for i, (image, heading, metrics) in enumerate(panels):
        tile = image.copy()
        scale = TILE / max(tile.size)
        size = (round(tile.width * scale), round(tile.height * scale))
        # Upscaled crops keep hard pixels so compression artefacts stay visible.
        resample = Image.Resampling.LANCZOS if scale < 1 else Image.Resampling.NEAREST
        tile = tile.resize(size, resample)
        x = PAD + i * (TILE + PAD)
        frame = Image.new("RGB", (TILE, TILE), (14, 14, 14))
        frame.paste(tile, ((TILE - tile.width) // 2, (TILE - tile.height) // 2))
        sheet.paste(frame, (x, PAD))
        draw.text((x, PAD + TILE + 6), heading, font=title, fill=INK)
        draw.text((x, PAD + TILE + 27), metrics, font=detail, fill=MUTED)
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"fig-{name}.png"
    sheet.save(path, optimize=True)
    print("wrote", path.relative_to(REPO_ROOT))


def _run(study: str, index: int, chain: list[dict[str, Any]], display: service.Display,
         crop: tuple[float, float, float, float] | None = None) -> tuple[Image.Image, dict]:
    result = service.process_slice(study, index, parse_chain(chain), display)
    return _crop(_decode(result["image"]), crop), result


def _quality(result: dict) -> str:
    q = result["quality"]
    return f"PSNR {q['psnr']:.1f} dB · SSIM {q['ssim']:.3f}" if q else ""


def denoising() -> None:
    d = service.Display(40, 400)
    crop = (0.18, 0.18, 0.82, 0.82)
    original = _crop(_decode(service.slice_png("ct-chest", 58, d)), crop)
    noise: dict[str, Any] = {"algorithm": "poisson_noise", "params": {"peak_counts": 60}}
    noisy, r1 = _run("ct-chest", 58, [noise], d, crop)
    panels = [(original, "Original CT (soft-tissue window)", "LIDC-IDRI-0365, slice 59"),
              (noisy, "+ Poisson noise (60 photons)", _quality(r1))]
    for algorithm, params, heading in [
        # Parameters: best PSNR of a small grid search for each filter at this noise level.
        ("gaussian", {"sigma": 1.0}, "→ Gaussian, σ = 1 px"),
        ("bilateral", {"sigma_spatial": 1.5, "sigma_range_pct": 40}, "→ Bilateral, σ_r = 40 %"),
        ("perona_malik", {"iterations": 10, "kappa_pct": 20, "step": 0.2},
         "→ Perona-Malik, κ = 20 %"),
    ]:
        step: dict[str, Any] = {"algorithm": algorithm, "params": params}
        image, r = _run("ct-chest", 58, [noise, step], d, crop)
        panels.append((image, heading, _quality(r)))
    _strip(panels, "denoising")


def contrast() -> None:
    info = store.info("mr-brain-detail")
    d = service.Display(*info.window)
    original = _decode(service.slice_png("mr-brain-detail", 18, d))
    panels = [(original, "Brain MRI, T1 (default window)", "Lüsebrink et al., sub-01")]
    for algorithm, params, heading in [
        ("histogram_equalization", {}, "Histogram equalisation"),
        ("clahe", {"clip_limit": 2.5, "grid": 8}, "CLAHE (clip 2.5, 8×8 tiles)"),
    ]:
        image, r = _run("mr-brain-detail", 18, [{"algorithm": algorithm, "params": params}], d)
        panels.append((image, heading, _quality(r)))
    _strip(panels, "contrast")


def canny() -> None:
    info = store.info("mr-brain-detail")
    d = service.Display(*info.window)
    _, result = _run("mr-brain-detail", 18, [{"algorithm": "canny"}], d)
    names = {"smoothed": "1 · Gaussian smoothing", "gradient_magnitude": "2 · Sobel |∇I|",
             "non_maximum_suppression": "3 · Non-maximum suppression"}
    panels = [(_decode(s["image"]), names[s["name"]], "") for s in result["steps"]]
    panels.append((_decode(result["image"]), "4 · Hysteresis (8 % / 20 %)",
                   f"{result['extras']['edge_fraction'] * 100:.1f} % edge pixels"))
    _strip(panels, "canny")


def segmentation() -> None:
    d = service.Display(40, 400)
    panels = []
    segmentations: list[tuple[list[dict[str, Any]], str]] = [
        ([{"algorithm": "otsu"}], "Otsu"),
        ([{"algorithm": "percentile_threshold", "params": {"percentile": 92}},
          {"algorithm": "morph_opening", "params": {"radius": 2}}], "Top 8 % → opening r = 2"),
    ]
    for chain, heading in segmentations:
        image, r = _run("ct-chest", 58, chain, d)
        e = r["extras"]
        text = f"area {e['area_mm2'] / 100:.0f} cm²"
        if "threshold" in e:
            text = f"t = {e['threshold']:.0f} HU · " + text
        panels.append((image, heading, text))
    edges, r = _run("ct-chest", 58, [{"algorithm": "sobel"}], d)
    panels.append((edges, "Sobel |∇I| (auto-scaled)", "derived map, own dynamic range"))
    _strip(panels, "segmentation")


def compression() -> None:
    info = store.info("mr-brain-detail")
    d = service.Display(*info.window)
    crop = (0.3, 0.25, 0.7, 0.6)
    original = _crop(_decode(service.slice_png("mr-brain-detail", 18, d)), crop)
    panels = [(original, "Original (zoomed)", "")]
    schemes: list[tuple[list[dict[str, Any]], str]] = [
        ([{"algorithm": "svd", "params": {"rank": 30}}], "SVD, rank 30"),
        ([{"algorithm": "jpeg_dct", "params": {"quality": 10}}], "JPEG-style DCT, q = 10"),
        ([{"algorithm": "haar_wavelet", "params": {"levels": 4, "keep_pct": 3}}],
         "Haar, 4 levels, 3 %"),
    ]
    for chain, heading in schemes:
        image, r = _run("mr-brain-detail", 18, chain, d, crop)
        ratio = r["extras"]["coefficient_ratio"]
        panels.append((image, heading, f"{_quality(r)} · {ratio:.0f}:1"))
    _strip(panels, "compression")


def frequency() -> None:
    info = store.info("mr-brain-detail")
    d = service.Display(*info.window)
    _, spectrum = _run("mr-brain-detail", 18, [{"algorithm": "fft_spectrum"}], d)

    def lowpass(order: int) -> tuple[Image.Image, dict]:
        params = {"cutoff": 0.12, "order": order}
        return _run("mr-brain-detail", 18, [{"algorithm": "fft_lowpass", "params": params}], d)

    ideal, r0 = lowpass(0)
    smooth, r4 = lowpass(4)
    _strip([
        (_decode(spectrum["image"]), "Log spectrum, log |F|", "low frequencies at the centre"),
        (_decode(r0["steps"][1]["image"]), "Ideal low-pass H, f₀ = 0.12", ""),
        (ideal, "Ideal: Gibbs ringing", _quality(r0)),
        (smooth, "Butterworth n = 4", _quality(r4)),
    ], "frequency")


def volume() -> None:
    ct = store.info("ct-chest")
    _, rows, cols = ct.shape
    soft = service.Display(40, 400)
    bone = service.Display(300, 1500)
    lung = service.Display(-600, 1500)
    coronal = service.plane_png("ct-chest", "coronal", rows // 2, soft)
    sagittal = service.plane_png("ct-chest", "sagittal", cols // 2, soft)
    mip = service.projection_png("ct-chest", "coronal", "mip", None, None, bone)
    minip = service.projection_png("ct-chest", "axial", "minip", 58, 15, lung)
    _strip([
        (_decode(coronal), "Coronal reformat", "3 mm slices, square mm pixels"),
        (_decode(sagittal), "Sagittal reformat", ""),
        (_decode(mip), "Coronal MIP (bone window)", "whole volume"),
        (_decode(minip), "Axial MinIP, 15 mm slab", "airways (lung window)"),
    ], "volume")


def main() -> None:
    for make in (denoising, contrast, canny, segmentation, compression, frequency, volume):
        make()


if __name__ == "__main__":
    main()
