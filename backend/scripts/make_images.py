"""Regenerate every image in docs/images/ from a real run of the app.

    make images

or, with frontend/dist already built, `cd backend && python -m scripts.make_images`.

1. Methods figures (fig-*.png), through the same code paths as the app.
2. Feature screenshots (ui-*.png) and the demo GIF, captured with Playwright from a
   server started on the bundled data, with an empty temporary uploads folder.

Needs Node, the frontend dev dependencies and a Chromium for Playwright
(`npx playwright install chromium`, or CHROME_PATH pointing to one).
"""

from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops

from app.core.config import REPO_ROOT
from scripts import make_figures

IMAGES = REPO_ROOT / "docs" / "images"
FRONTEND = REPO_ROOT / "frontend"
GIF_WIDTH = 880
# Waits on the server are shortened in the GIF; motion plays at its recorded speed.
MAX_FRAME_MS = 500


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _serve(port: int, data_dir: Path) -> subprocess.Popen[bytes]:
    env = {**os.environ, "WORKBENCH_DATA_DIR": str(data_dir)}
    server = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port)],
        cwd=REPO_ROOT / "backend", env=env,
    )
    for _ in range(120):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=1)
            return server
        except OSError:
            time.sleep(0.5)
    server.kill()
    raise RuntimeError("the server did not start")


def _palette(mosaic: Image.Image) -> Image.Image:
    """255 colours: greys and tints from the whole picture, the rest from its saturated pixels.

    Scans and page background cover most of the area, so a plain median cut would leave
    almost no entries for the category accents.
    """
    pixels = np.asarray(mosaic).reshape(-1, 3)
    chroma = np.ptp(pixels.astype(np.int16), axis=1)
    vivid = pixels[chroma > 50]
    colours: list[int] = []
    for part, count in ((pixels, 135), (vivid, 120)):
        reduced = Image.fromarray(part[None]).quantize(count, method=Image.Quantize.MEDIANCUT)
        colours += (reduced.getpalette() or [])[: 3 * count]
    palette = Image.new("P", (1, 1))
    palette.putpalette(colours)
    return palette


def _gif(frames_dir: Path) -> None:
    """Assemble the recorded frames on one shared palette, merging identical ones.

    A single palette keeps unchanged pixels identical from frame to frame, so the GIF
    stores only the regions that change.
    """
    index = json.loads((frames_dir / "demo.json").read_text())
    frames: list[Image.Image] = []
    durations: list[int] = []
    previous: Image.Image | None = None
    for i, entry in enumerate(index):
        rgb = Image.open(frames_dir / entry["file"]).convert("RGB")
        rgb = rgb.resize((GIF_WIDTH, round(rgb.height * GIF_WIDTH / rgb.width)),
                         Image.Resampling.LANCZOS)
        end = index[i + 1]["t"] if i + 1 < len(index) else entry["t"] + 2500
        duration = min(MAX_FRAME_MS, max(20, end - entry["t"]))
        if previous is not None and ImageChops.difference(rgb, previous).getbbox() is None:
            durations[-1] = min(durations[-1] + duration, 2 * MAX_FRAME_MS)
            continue
        frames.append(rgb)
        durations.append(duration)
        previous = rgb
    durations[-1] = 2500
    sample = frames[:: max(1, len(frames) // 24)]
    mosaic = Image.new("RGB", (frames[0].width, frames[0].height * len(sample)))
    for i, f in enumerate(sample):
        mosaic.paste(f, (0, i * f.height))
    palette = _palette(mosaic)
    indexed = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f in frames]
    indexed[0].save(IMAGES / "demo.gif", save_all=True, append_images=indexed[1:],
                    duration=durations, loop=0, optimize=False, disposal=1)
    size = (IMAGES / "demo.gif").stat().st_size / 1e6
    seconds = sum(durations) / 1000
    print(f"wrote docs/images/demo.gif ({len(frames)} frames, {seconds:.0f} s, {size:.1f} MB)")


def main() -> None:
    if not (FRONTEND / "dist" / "index.html").exists():
        sys.exit("build the web client first: cd frontend && npm run build")
    make_figures.main()
    port = _free_port()
    with tempfile.TemporaryDirectory() as tmp:
        server = _serve(port, Path(tmp) / "data")
        try:
            frames = Path(tmp) / "frames"
            subprocess.run(["node", "scripts/capture.mjs", f"http://127.0.0.1:{port}",
                            str(IMAGES), str(frames)], cwd=FRONTEND, check=True)
            _gif(frames)
        finally:
            server.terminate()
            server.wait(timeout=10)


if __name__ == "__main__":
    main()
