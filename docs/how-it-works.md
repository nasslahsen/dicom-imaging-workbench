# How it works

```mermaid
flowchart LR
  subgraph Browser["Browser: React + TypeScript"]
    UI["Workspace<br/>generic algorithm panel · viewer · results"]
    I18N["i18n (en, fr)<br/>theory cards (KaTeX)"]
    GL["3-D view<br/>WebGL 2 ray caster · surface"]
  end
  subgraph Server["FastAPI: one process, one port"]
    API["HTTP API<br/>sync handlers → threadpool"]
    SVC["service<br/>render · metrics · caches"]
    REG["algorithm registry<br/>params · output domain"]
    PROC["processing/*<br/>pure NumPy functions"]
    STORE["study store<br/>LRU of decoded volumes"]
    DEID["de-identification guard"]
  end
  FILES[("data/ samples (read-only)<br/>data/uploads/")]
  UI -- "JSON + PNG" --> API
  GL -- "binary volume or mesh" --> API
  API --> SVC --> REG --> PROC
  SVC --> STORE --> FILES
  API --> DEID
```

Design decisions worth knowing:

- **One registry, one panel.** Each algorithm declares its parameters (range, step, unit) and the
  *domain* of its output (`raw`, `unit`, `derived`, `mask`). The server validates requests against
  it, the client builds its sliders from it, and the domain decides how the result is drawn.
- **Stateless processing.** The client sends the whole chain for the current slice; the server
  recomputes it from raw pixels and caches the result. Changing the window only re-renders.
- **Never blocking.** Handlers are synchronous functions, which FastAPI runs in a threadpool;
  the client debounces and aborts superseded requests. Every algorithm stays under ~0.5 s on a
  512 × 512 slice at its slider maxima (median 8 ms at defaults on 4 CPUs),
  and under about 3 s on a 4-megapixel X-ray.
- **Geometry.** Slices are sorted along the slice normal (not by instance number), spacing comes
  from `ImagePositionPatient`, and every view is resampled to square millimetre pixels.

## Without a server

`make browser` builds the [online version](https://dicom-workbench.oumayma.workers.dev), a static website:

- The same Python code runs in the visitor's browser with [Pyodide](https://pyodide.org). A service worker
  hands every `/api/` request to a Web Worker, which calls the FastAPI routes directly.
- The home page and the first image of each scan are recorded when the site is built, so they show at once.
  The workspace then downloads about 35 MB of Python and libraries in the background.
- Each scan is downloaded when it is opened. Most are lighter copies, listed in [`data/README.md`](../data/README.md).
- Opened files never leave the computer.

## Everything in the workspace

- **Layers.** Algorithms stack above the original slice. Layers can be hidden, reordered, deleted
  and edited at any time, with undo and redo. The result is recomputed whenever the slice, the
  window or a parameter changes, so what you see always matches the current settings.
- **Opacity and masks.** Each layer has an opacity and an optional mask. Two images in scanner units
  are mixed in scanner units, so PSNR and SSIM stay meaningful.
- **Selections.** Rectangle, ellipse, lasso, or one click that grows over connected pixels of similar
  intensity. A selection gives its area, mean, standard deviation, median and range (in HU on CT),
  and masks the next algorithm.
- **Volume rendering.** A ray caster written in GLSL draws CT and MR volumes with light and soft
  shadows. Presets show vessels, bone, muscle or lungs on CT, and the brain, all tissue or glass on MR.
  Cut planes open the volume. It needs WebGL 2.
- **Brain extraction.** On T1 brain MRI, the brain is separated from the skull and scalp with
  thresholds, erosion and connected components, after correcting the uneven brightness of the scan.
  Scans where no plausible brain is found are refused with a message.
- **Measurements.** Lengths in millimetres and angles in degrees, kept per slice, with handles that
  can be dragged. `P` plays the slices of a series.
- **X-rays and mammograms.** CR, DX and MG images open like any scan, bone bright, without the volume views.
- **An editor, not a form.** Menus, an options bar for the active tool, a tool strip, tabs for
  several open scans, rulers in millimetres, a filmstrip of slices and keyboard shortcuts.
- **Any acquisition plane.** Axial, coronal and sagittal series are turned to their usual reading
  orientation from the header, and the three views follow the patient's axes.
- **Correct display for every kind of output.** Intensities are drawn with the viewer's window;
  contrast operators work on display intensities; derived maps (gradients, spectra) are
  auto-scaled to their own range; masks are overlaid on the original. The same tools give
  meaningful images on CT (HU) and on MR (arbitrary units).
- **Quantitative results.** PSNR and SSIM (Wang et al., 2004) against the original, after every
  step; threshold values, mask areas, coefficient ratios, retained energy, histograms before/after.
- **Viewer.** Window/level drag, CT presets, five colour maps, zoom, pan, flip, rotate, invert,
  keyboard and wheel navigation, PNG export, a DICOM header viewer.
- **Uploads.** Files, folders or drag-and-drop; one study per series; multi-frame objects; any
  file names. Stored locally under `data/uploads/` (a Docker volume in the container), deletable.
- **Privacy.** Identifying header values (names, IDs, birth dates, institutions, operators, also
  inside nested sequences) are never sent to the browser. Uploads never leave the machine.

## Screens

<table>
<tr>
<td><img src="images/ui-three-views.png" alt="Three linked orthogonal views"></td>
<td><img src="images/ui-3d-heart.png" alt="Heart CT in 3-D"></td>
</tr>
<tr><td align="center">Three linked views</td><td align="center">Heart CT, volume rendering with a front cut</td></tr>
<tr>
<td><img src="images/ui-projection.png" alt="Coronal maximum intensity projection of the whole-body CT"></td>
<td><img src="images/ui-spine.png" alt="Sagittal T2 MRI of the spine"></td>
</tr>
<tr><td align="center">Maximum intensity projection</td><td align="center">Sagittal spine MRI</td></tr>
<tr>
<td><img src="images/ui-selection.png" alt="White matter selected with one click, with its area and intensities"></td>
<td><img src="images/ui-menu.png" alt="The Filter menu open over a brain MRI"></td>
</tr>
<tr><td align="center">Selection with area and intensities</td><td align="center">Every algorithm in the Filter menu</td></tr>
<tr>
<td><img src="images/ui-measure.png" alt="Knee X-ray with a length and an angle"></td>
<td><img src="images/ui-3d-legs.png" alt="Bones and arteries from the abdomen to the feet, in 3-D"></td>
</tr>
<tr><td align="center">Length and angle on a knee X-ray</td><td align="center">Bones and arteries, from a leg CT</td></tr>
<tr>
<td colspan="2"><img src="images/ui-segmentation.png" alt="Otsu segmentation of the chest CT"></td>
</tr>
<tr><td colspan="2" align="center">Otsu mask with its threshold and area</td></tr>
</table>

## Project structure

```
backend/
  app/api/routes.py        HTTP endpoints
  app/core/                volume loading, study store, rendering, service layer, de-identification
  app/processing/          algorithms (pure NumPy), registry, metrics, volume operations
  scripts/                 README figures, screenshots and demo
  tests/                   pytest suite
frontend/src/
  api/                     typed client
  components/home/         home page: a working miniature of the editor, on real scans
  components/workspace/    viewer, panels, 3-D views
  i18n/, theory/           translations and theory content (en, fr)
data/                      bundled DICOM series + manifest; your uploads (git-ignored)
docs/images/               figures, screenshots and demo, from `make images`
```

## Planned, not implemented yet

- Physically based noise: Rician noise for MR, low-dose CT simulated in the projection domain
  (Radon transform → Poisson → filtered back-projection).
- Multi-class segmentation (multi-Otsu, region growing, k-means) and DICOM-SEG export.
- NIfTI input and 3-D (volumetric) filtering.
- Zoom and pan in the three-view and projection modes.
