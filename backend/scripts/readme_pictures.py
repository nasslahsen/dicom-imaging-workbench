"""Still pictures of the README, made from the app's own output.

    python -m scripts.readme_pictures [base-url]

Needs the app to be running. Writes docs/images/layers.webp (one brain, one strip for each
category of algorithms) and docs/images/scans.webp (the fifteen scans).
"""

import base64
import io
import json
import sys
import urllib.request
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageOps

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
OUT = Path(__file__).resolve().parents[2] / "docs" / "images"
WIDTH = 1600
PANEL = (24, 24, 27)

BRAIN = "mr-brain-detail"
# One algorithm for each category, in the order of the README table.
STRIPS: list[tuple[str, dict[str, float]]] = [
    ("speckle_noise", {"variance": 0.06}),
    ("median", {"size": 9}),
    ("fft_highpass", {"cutoff": 0.04, "order": 2}),
    ("clahe", {"clip_limit": 5, "grid": 8}),
    ("otsu", {}),
    ("canny", {"sigma": 1.5, "low_pct": 4, "high_pct": 9}),
    ("morph_gradient", {"radius": 2}),
    ("svd", {"rank": 10}),
]

# Scans that look better away from the middle: slice (0 to 1), then the left, top and side of the
# square to show (0 to 1, as a share of the picture's shorter side).
VIEWS: dict[str, tuple[float, tuple[float, float, float]]] = {
    "mg-breast": (0, (0, 0.1, 1)),
    "mr-brain-t2": (0.5, (0.13, 0.08, 0.78)),
    "mr-hips": (0.33, (0.1, 0, 0.8)),
    "mr-spine": (0.5, (0.2, 0.1, 0.65)),
    "ct-abdomen": (0.5, (0, 0.12, 0.94)),
    "ct-body": (0.76, (0, 0.04, 1)),
    "ct-legs": (0.43, (0.13, 0.33, 0.6)),
    "xr-knee": (0, (0.05, 0.25, 0.9)),
}


def fetch(path: str, body: dict[str, Any] | None = None) -> bytes:
    data = json.dumps(body).encode() if body else None
    request = urllib.request.Request(BASE + path, data, {"Content-Type": "application/json"})
    with urllib.request.urlopen(request) as response:
        content: bytes = response.read()
    return content


def rounded(picture: Image.Image, radius: int = 24) -> Image.Image:
    mask = Image.new("L", (picture.width * 2, picture.height * 2), 0)
    box = (0, 0, mask.width - 1, mask.height - 1)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius * 2, fill=255)
    picture.putalpha(mask.resize(picture.size, Image.Resampling.LANCZOS))
    return picture


def layers(study: dict[str, Any], height: int = 1160) -> Image.Image:
    """The same slice, lying on its side, computed in a different way in each strip."""
    level, width = study["window"]
    index = study["shape"][0] // 2
    sheet = Image.new("RGB", (WIDTH, height), PANEL)
    step = WIDTH / len(STRIPS)
    for n, (algorithm, params) in enumerate(STRIPS):
        body = {
            "chain": [{"algorithm": algorithm, "params": params}],
            "level": level,
            "width": width,
        }
        answer = json.loads(fetch(f"/api/studies/{study['id']}/slices/{index}/process", body))
        picture = Image.open(io.BytesIO(base64.b64decode(answer["image"].split(",")[1])))
        image = picture.convert("RGB").transpose(Image.Transpose.ROTATE_90)
        image = image.crop((36, 0, image.width - 36, image.height))
        image = ImageOps.fit(image, sheet.size, Image.Resampling.LANCZOS)
        left, right = round(n * step), round((n + 1) * step)
        sheet.paste(image.crop((left, 0, right - 3, height)), (left, 0))
    return rounded(sheet)


def scans(studies: list[dict[str, Any]], columns: int = 5, gap: int = 8) -> Image.Image:
    """One slice of every scan, in its default window."""
    side = (WIDTH - gap * (columns + 1)) // columns
    rows = -(-len(studies) // columns)
    sheet = Image.new("RGB", (WIDTH, rows * (side + gap) + gap), PANEL)
    for n, study in enumerate(studies):
        level, width = study["window"]
        depth, (x, y, zoom) = VIEWS.get(study["id"], (0.5, (0, 0, 0)))
        index = int(study["shape"][0] * depth) if study["volumetric"] else 0
        path = f"/api/studies/{study['id']}/slices/{index}.png?level={level}&width={width}"
        image = Image.open(io.BytesIO(fetch(path))).convert("RGB")
        if zoom:
            short = min(image.size)
            image = image.crop(
                (int(x * short), int(y * short), int((x + zoom) * short), int((y + zoom) * short))
            )
        image = ImageOps.fit(image, (side, side), Image.Resampling.LANCZOS)
        sheet.paste(image, (gap + n % columns * (side + gap), gap + n // columns * (side + gap)))
    return rounded(sheet)


if __name__ == "__main__":
    library = json.loads(fetch("/api/studies"))
    brain = next(study for study in library if study["id"] == BRAIN)
    layers(brain).save(OUT / "layers.webp", quality=84, method=6)
    scans(library).save(OUT / "scans.webp", quality=84, method=6)
