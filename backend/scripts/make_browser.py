"""Build the version of the app that runs entirely in the visitor's browser.

    python -m scripts.make_browser            # writes frontend/dist-browser/

The result is a folder of static files for any web host. It holds the web client, the Python
code of `app/` with Pyodide and the libraries it needs, the bundled scans as packs, and the
answers the first screens ask for, recorded from a real server so that they show at once.
Serve it locally with `cd frontend && npx vite preview --outDir dist-browser`.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from app.core import pack
from app.core.config import REPO_ROOT
from scripts.make_images import FRONTEND, _free_port, _serve

OUT = FRONTEND / "dist-browser"
LIVE = "https://dicom-workbench.oumayma.workers.dev"
PYODIDE = FRONTEND / "node_modules" / "pyodide"
PART = 20 << 20  # static hosts limit the size of a file (25 MiB on Cloudflare)

# (pixels averaged per side, rounding step): the copies of large scans are lighter.
LIGHTER = {
    "mr-brain-7t": (1, 8), "mr-brain-detail": (1, 8), "ct-heart": (1, 4), "ct-chest": (1, 4),
    "ct-abdomen": (1, 4), "ct-body": (2, 2), "ct-legs": (2, 2), "xr-skull": (2, 1),
    "xr-shoulder": (2, 1), "xr-elbow": (2, 1), "xr-knee": (2, 1), "mg-breast": (2, 1),
}
CORE = ["numpy", "scipy", "pillow", "fastapi", "pydantic"]
LATER = ["scikit-image"]  # only for surfaces and selection outlines
UNUSED = {"networkx", "imageio", "pywavelets"}  # dependencies of scikit-image modules not used here
FROM_PYPI = {
    "pydicom": "3.0.2", "pydantic-settings": "2.16.4", "python-dotenv": "1.2.4",
    "python-multipart": "0.0.37",
}


def _data(study: str, light: Path) -> tuple[str, list[int], str]:
    """Write the lighter copy of one series, and its pack in parts."""
    reduce, step = LIGHTER.get(study, (1, 1))
    datasets = pack.read(REPO_ROOT / "data" / study, reduce, step)
    packed = pack.pack(datasets)
    folder = light / study
    folder.mkdir(parents=True)
    for i, content in enumerate(pack.unpack(packed)):
        (folder / f"{i:04d}.dcm").write_bytes(content)
    version = hashlib.sha256(packed).hexdigest()[:10]
    parts = [packed[i : i + PART] for i in range(0, len(packed), PART)]
    for i, part in enumerate(parts):
        (OUT / "scans" / f"{study}-{version}-{i}.bin").write_bytes(part)
    return study, [len(p) for p in parts], version


def _with_dependencies(names: list[str], packages: dict[str, dict]) -> list[str]:
    found: list[str] = []
    stack = list(reversed(names))
    while stack:
        name = stack.pop().lower().replace("_", "-").replace(".", "-")
        if name not in found and name not in UNUSED:
            found.append(name)
            stack += packages[name]["depends"]
    return found


def _python(wheels: Path | None) -> dict[str, list[dict[str, str | int]]]:
    """Copy Pyodide and the packages; return the files to load at the start and later."""
    target = OUT / "python"
    target.mkdir()
    for name in ("pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip",
                 "pyodide-lock.json"):
        shutil.copy(PYODIDE / name, target)
    lock = json.loads((PYODIDE / "pyodide-lock.json").read_text())
    packages = {k.lower().replace("_", "-").replace(".", "-"): v
                for k, v in lock["packages"].items()}
    version = json.loads((PYODIDE / "package.json").read_text())["version"]
    core = _with_dependencies(CORE, packages)
    later = [n for n in _with_dependencies(LATER, packages) if n not in core]
    for name in core + later:
        file, expected = packages[name]["file_name"], packages[name]["sha256"]
        if wheels:
            content = (wheels / file).read_bytes()
        else:
            url = f"https://cdn.jsdelivr.net/pyodide/v{version}/full/{file}"
            content = urllib.request.urlopen(url, timeout=120).read()
        if hashlib.sha256(content).hexdigest() != expected:
            raise RuntimeError(f"{file} does not match the checksum of Pyodide {version}")
        (target / file).write_bytes(content)
    subprocess.run([sys.executable, "-m", "pip", "download", "-q", "--no-deps", "-d", str(target),
                    *(f"{n}=={v}" for n, v in FROM_PYPI.items())], check=True)
    pure = sorted(p.name for p in target.glob("*.whl")
                  if p.name not in {packages[n]["file_name"] for n in core + later})
    with zipfile.ZipFile(target / "app.zip", "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted((REPO_ROOT / "backend" / "app").rglob("*.py")):
            archive.write(path, path.relative_to(REPO_ROOT / "backend"))

    def entry(file: str) -> dict[str, str | int]:
        return {"file": file, "size": (target / file).stat().st_size}

    runtime = ["pyodide.asm.wasm", "python_stdlib.zip", "app.zip"]
    return {
        "runtime": [entry(f) for f in runtime],
        "core": [entry(packages[n]["file_name"]) for n in core] + [entry(f) for f in pure],
        "later": [entry(packages[n]["file_name"]) for n in later],
    }


def _link_preview(url: str) -> None:
    """The picture and text that chats and social networks show for the address."""
    shutil.copy(REPO_ROOT / "docs" / "images" / "social-preview.png", OUT)
    tags = {
        "og:title": "DICOM Workbench", "og:type": "website", "og:url": url,
        "og:description": "Image processing on real CT, MRI and X-ray scans, in your browser.",
        "og:image": f"{url}/social-preview.png", "twitter:card": "summary_large_image",
    }
    meta = "".join(f'<meta property="{k}" content="{v}" />\n    ' for k, v in tags.items())
    page = OUT / "index.html"
    page.write_text(page.read_text().replace("<title>", meta + "<title>"))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--wheels", type=Path, help="folder of an unpacked Pyodide release, "
                        "instead of downloading the packages")
    parser.add_argument("--url", default=LIVE, help="address of the site, for link previews")
    args = parser.parse_args()
    env = {**os.environ, "PATH": os.environ["PATH"]}
    subprocess.run(["npx", "vite", "build", "--mode", "browser", "--outDir", str(OUT),
                    "--emptyOutDir"], cwd=FRONTEND, check=True, env=env)
    for font in [*OUT.glob("assets/*.ttf"), *OUT.glob("assets/*.woff")]:
        font.unlink()  # every browser that can run this uses the woff2 files
    (OUT / "scans").mkdir()
    _link_preview(args.url)
    shutil.copy(FRONTEND / "browser" / "sw.js", OUT)
    shutil.copy(FRONTEND / "browser" / "_headers", OUT)
    files = _python(args.wheels)
    manifest = json.loads((REPO_ROOT / "data" / "manifest.json").read_text())
    with tempfile.TemporaryDirectory() as tmp:
        light = Path(tmp) / "data"
        with ProcessPoolExecutor(3) as pool:
            scans = {study: {"parts": parts, "version": version} for study, parts, version
                     in pool.map(_data, manifest, [light] * len(manifest))}
        slim = {k: {**v, "files": {}} for k, v in manifest.items()}
        for path in (light / "manifest.json", OUT / "scans" / "manifest.json"):
            path.write_text(json.dumps(slim))
        port = _free_port()
        # The normal client is recorded against a normal server that reads the lighter copies.
        os.environ["WORKBENCH_SAMPLES_DIR"] = str(light)
        server = _serve(port, Path(tmp) / "uploads")
        try:
            subprocess.run(["node", "scripts/record.mjs", f"http://127.0.0.1:{port}",
                            str(OUT / "recorded")], cwd=FRONTEND, check=True)
        finally:
            server.terminate()
            server.wait(timeout=10)
    (OUT / "engine.json").write_text(json.dumps({"python": files, "scans": scans}))
    size = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file()) / 1e6
    count = sum(p.is_file() for p in OUT.rglob("*"))
    print(f"wrote {OUT} ({count} files, {size:.0f} MB)")


if __name__ == "__main__":
    main()
