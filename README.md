<div align="center">

<img src="frontend/public/favicon.svg" width="88" alt="">

# DICOM Workbench

A photo editor for medical scans.<br>
Stack filters on a CT, MRI or X-ray, measure it, and turn it around in 3D.

**[Open it in your browser](https://dicom-workbench.oumayma.workers.dev)**

<p>
<img src="https://img.shields.io/badge/Python-5B2BE0?logo=python&amp;logoColor=white" alt="Python">
<img src="https://img.shields.io/badge/TypeScript-5B2BE0?logo=typescript&amp;logoColor=white" alt="TypeScript">
<img src="https://img.shields.io/badge/NumPy-5B2BE0?logo=numpy&amp;logoColor=white" alt="NumPy">
<img src="https://img.shields.io/badge/SciPy-5B2BE0?logo=scipy&amp;logoColor=white" alt="SciPy">
<img src="https://img.shields.io/badge/FastAPI-5B2BE0?logo=fastapi&amp;logoColor=white" alt="FastAPI">
<img src="https://img.shields.io/badge/React-5B2BE0?logo=react&amp;logoColor=white" alt="React">
<img src="https://img.shields.io/badge/Three.js-5B2BE0?logo=threedotjs&amp;logoColor=white" alt="Three.js">
<img src="https://img.shields.io/badge/Pyodide-5B2BE0?logo=pyodide&amp;logoColor=white" alt="Pyodide">
<img src="https://img.shields.io/badge/Docker-5B2BE0?logo=docker&amp;logoColor=white" alt="Docker">
<img src="https://img.shields.io/badge/Cloudflare-5B2BE0?logo=cloudflare&amp;logoColor=white" alt="Cloudflare">
</p>

</div>

<!-- WHY: two or three sentences from Oumayma go here. Why this project? -->

<a href="https://dicom-workbench.oumayma.workers.dev"><img src="docs/images/demo.webp" width="100%" alt="The app in use: edges drawn over a brain MRI with a before and after slider, white matter selected with one click, three linked views, a brain turning in 3D, and a knee X-ray being measured"></a>

Hospital scans come as DICOM files, which normal photo software cannot open. DICOM Workbench opens
them at their real size in millimetres, and you can follow what each image processing method does to the
image.

> [!IMPORTANT]
> DICOM Workbench is made for teaching. Do not use it for diagnosis.

## 3D view

<img src="docs/images/bodies.webp" width="100%" alt="Four scans turning in 3D: a brain, a whole skeleton, a heart with its vessels, and legs with their arteries">

A CT or an MRI is a stack of slices. The 3D view sends rays through the whole stack, so you see bone,
vessels, muscle, lungs or the brain itself. You can turn it and cut into it,
and there are three linked views to follow one point.

## 32 algorithms used as layers

<img src="docs/images/layers.webp" width="100%" alt="One brain MRI in eight strips, each computed with a different kind of algorithm">

This is one brain MRI in eight strips, one for each family of algorithms. From left to right:

| Family | Algorithms |
|:--|:--|
| Noise | Gaussian, salt and pepper, Poisson, speckle, uniform |
| Filtering | Gaussian, median, bilateral, Perona-Malik |
| Frequency | Low-pass, high-pass, band-pass, spectrum |
| Contrast | Histogram equalisation, CLAHE, gamma, stretch |
| Segmentation | Otsu, adaptive, percentile |
| Edges | Sobel, Prewitt, Marr-Hildreth, Canny |
| Morphology | Erosion, dilation, opening, closing, gradient |
| Compression | SVD, JPEG-style DCT, Haar wavelet |

Each layer has live sliders, a before and after view, and a page with its formula, when to use it and
what to watch out for. Most are written from their formulas. [See them all](docs/algorithms.md).

## Measuring and selecting

<img src="docs/images/measure.webp" width="100%" alt="A knee X-ray with a width of 94.3 mm and an angle of 176.2 degrees, and a brain MRI with its white matter selected">

Draw a line for a length in millimetres, or two lines for an angle. Click on a tissue to select it and
get its area and its average intensity.

## The fifteen scans included

<img src="docs/images/scans.webp" width="100%" alt="The fifteen scans: brains, skull, spine, shoulder, elbow, breast, heart, chest, abdomen, whole body, hips, legs and knee">

They go from a 7-tesla brain MRI to a whole-body CT. All are public and de-identified. You can also
open your own files: on the website, they never leave your computer.

## How it works

```mermaid
flowchart LR
    A[DICOM file] --> B[pydicom<br>size and orientation]
    B --> C[NumPy and SciPy<br>32 algorithms]
    C --> D[React<br>layers and tools]
    B --> E[Three.js and GLSL<br>3D ray casting]
    E --> D
```

The website has no server: Pyodide runs the same Python code inside your browser. On your own
computer, FastAPI runs it instead. [More about the architecture](docs/how-it-works.md).

| Part | Made with |
|:--|:--|
| Languages | Python, TypeScript, GLSL, CSS |
| Image processing | NumPy, SciPy, scikit-image, pydicom |
| App | FastAPI, React, Tailwind CSS |
| 3D | Three.js, with a WebGL ray caster |
| Website | Pyodide, hosted on Cloudflare |
| Tests | pytest, Ruff, mypy, ESLint, GitHub Actions |

## Is it correct?

94 automatic tests check the app. Some of them compare its algorithms with known references on the
real scans:

| Algorithm | Checked against |
|:--|:--|
| Otsu threshold | scikit-image |
| Histogram equalisation, CLAHE | scikit-image |
| Bilateral filter | scikit-image |
| Canny edges | scikit-image, precision and recall above 0.9 |
| Gaussian filter | SciPy |

These tests only cover the calculations. The app has not been tested for clinical use. The website uses lighter copies of most
scans, so its values can differ slightly from the full version. See [all results](docs/algorithms.md#results).

## Run it yourself

With Docker installed:

```bash
git clone https://github.com/nasslahsen/dicom-imaging-workbench.git
cd dicom-imaging-workbench
docker compose up --build
```

Then open <http://localhost:8000>. The download is about 440 MB, because the scans are included.

<details>
<summary>Without Docker, or as a static website</summary>

You need Python 3.11 or newer and Node 20 or newer.

```bash
make install        # once
make run            # the app on http://localhost:8000
make dev            # with automatic reload
make test lint      # what CI runs
make browser        # the static website, in frontend/dist-browser/
```

Without `make`, for example in Windows PowerShell:

```bash
python -m venv backend/.venv
backend/.venv/Scripts/pip install -e "backend[dev]"      # bin/ instead of Scripts/ on Linux and macOS
cd frontend && npm ci && npm run build && cd ..
cd backend && .venv/Scripts/uvicorn app.main:app --port 8000
```

</details>

## Project structure

| Folder | Content |
|:--|:--|
| `backend/` | The algorithms, the server and their tests, in Python |
| `frontend/` | The editor and the 3D view, in TypeScript |
| `frontend/browser/` | What the website needs to run without a server |
| `data/` | The fifteen scans and their sources |
| `docs/` | Algorithms, results and architecture |

## Credits

Made by **Oumayma Nasslahsen**, biomedical engineering student at the
École Supérieure Mohammed VI d’Ingénieurs en Sciences de la Santé, Rabat. Supervised by **Abdelilah Jilbab**.

The scans come from Lüsebrink et al., The Cancer Imaging Archive, the NCI Imaging Data Commons and the
NLM Visible Human Project. They stay under CC0, CC BY 3.0 or CC BY 4.0, and so do the pictures made
from them. [All sources and citations](data/README.md).

The code is under the [MIT License](LICENSE).
