"""HTTP API: studies, views, processing, uploads, privacy and responsiveness."""

from __future__ import annotations

import io
import threading
import time
from pathlib import Path

import numpy as np
import pydicom
import pytest
from fastapi.testclient import TestClient
from pydicom.dataset import Dataset
from pydicom.sequence import Sequence

from app.core import deid
from app.core.studies import store
from app.processing.registry import ALGORITHMS
from tests.conftest import synthetic_multiframe, synthetic_series

REPO = Path(__file__).resolve().parents[2]


def window_for(client: TestClient, study_id: str) -> dict[str, float]:
    level, width = client.get(f"/api/studies/{study_id}").json()["window"]
    return {"level": level, "width": width}


def test_samples_are_listed_with_attribution(client: TestClient) -> None:
    studies = {s["id"]: s for s in client.get("/api/studies").json()}
    assert {"ct-chest", "mr-brain-t2"} <= set(studies)
    assert studies["ct-chest"]["modality"] == "CT"
    assert studies["ct-chest"]["attribution"]["license"].startswith("CC BY")
    assert "patient_name" not in studies["mr-brain-t2"]


@pytest.mark.parametrize("path", [
    "/api/studies/ct-chest/slices/50.png",
    "/api/studies/ct-chest/planes/coronal/256.png",
    "/api/studies/mr-brain-t2/planes/sagittal/200.png",
    "/api/studies/ct-chest/projections/coronal.png?method=mip",
    "/api/studies/ct-chest/projections/axial.png?method=minip&center=50&slab_mm=15",
])
def test_views_render_png(client: TestClient, path: str) -> None:
    sep = "&" if "?" in path else "?"
    resp = client.get(f"{path}{sep}level=40&width=400&colormap=bone")
    assert resp.status_code == 200 and resp.content[:8] == b"\x89PNG\r\n\x1a\n"


def test_unknown_study_is_404(client: TestClient) -> None:
    assert client.get("/api/studies/nope").status_code == 404
    assert client.get("/api/studies/..%2F..%2Fetc/slices/0.png?level=0&width=1").status_code == 404


@pytest.mark.parametrize("study_id", ["ct-chest", "mr-brain-detail"])
def test_every_algorithm_runs_fast_on_every_sample(client: TestClient, study_id: str) -> None:
    window = window_for(client, study_id)
    for algorithm in ALGORITHMS.values():
        worst = {p.key: (p.max if p.key not in {"low_pct", "cutoff"} else p.min)
                 for p in algorithm.params}
        for params in ({}, worst):
            started = time.perf_counter()
            resp = client.post(f"/api/studies/{study_id}/slices/12/process",
                               json={"chain": [{"algorithm": algorithm.id, "params": params}],
                                     **window})
            elapsed = time.perf_counter() - started
            assert resp.status_code == 200, (algorithm.id, resp.text)
            assert elapsed < 2.0, f"{algorithm.id} took {elapsed:.2f}s"
            assert resp.json()["image"].startswith("data:image/png;base64,")


def test_process_reports_quality_and_a_trace(client: TestClient) -> None:
    body = {"chain": [{"algorithm": "gaussian_noise", "params": {"sigma_pct": 6}},
                      {"algorithm": "median", "params": {"size": 5}}],
            **window_for(client, "mr-brain-detail")}
    data = client.post("/api/studies/mr-brain-detail/slices/18/process", json=body).json()
    noisy, denoised = (t["quality"] for t in data["trace"])
    assert denoised["psnr"] > noisy["psnr"] and denoised["ssim"] > noisy["ssim"]
    assert data["histogram"]["after"] is not None


def test_threshold_reports_its_value_in_hounsfield_units(client: TestClient) -> None:
    body = {"chain": [{"algorithm": "otsu"}], "level": 40, "width": 400}
    data = client.post("/api/studies/ct-chest/slices/50/process", json=body).json()
    assert data["domain"] == "mask" and -900 < data["extras"]["threshold"] < 0
    assert data["histogram"]["marker"] is not None


def test_canny_returns_its_intermediate_steps(client: TestClient) -> None:
    body = {"chain": [{"algorithm": "canny"}], **window_for(client, "mr-brain-t2")}
    data = client.post("/api/studies/mr-brain-t2/slices/96/process", json=body).json()
    assert [s["name"] for s in data["steps"]] == [
        "smoothed", "gradient_magnitude", "non_maximum_suppression"]


@pytest.mark.parametrize("chain", [
    [{"algorithm": "does_not_exist"}],
    [{"algorithm": "gaussian", "params": {"sigma": 999}}],
    [{"algorithm": "gaussian", "params": {"radius": 1}}],
    [{"algorithm": "gaussian"}] * 9,
])
def test_invalid_chains_are_rejected(client: TestClient, chain: list[dict[str, object]]) -> None:
    resp = client.post("/api/studies/ct-chest/slices/0/process",
                       json={"chain": chain, "level": 40, "width": 400})
    assert resp.status_code == 422


def test_server_stays_responsive_during_heavy_processing(client: TestClient) -> None:
    heavy = {"chain": [{"algorithm": "bilateral", "params": {"sigma_spatial": 4}},
                       {"algorithm": "perona_malik", "params": {"iterations": 60}}] * 3,
             "level": 40, "width": 400}
    worker = threading.Thread(target=client.post,
                              args=("/api/studies/ct-chest/slices/40/process",),
                              kwargs={"json": heavy})
    worker.start()
    time.sleep(0.05)
    started = time.perf_counter()
    assert client.get("/api/health").status_code == 200
    assert time.perf_counter() - started < 0.5
    worker.join()


def test_surface_endpoint_returns_a_binary_mesh(client: TestClient) -> None:
    data = client.get("/api/studies/ct-chest/surface?level=250").content
    n_verts, n_faces = np.frombuffer(data[:8], np.uint32)
    assert len(data) == 8 + 12 * int(n_verts) + 12 * int(n_faces)
    assert client.get("/api/studies/ct-chest/surface?level=99999").status_code == 422


# ── uploads ───────────────────────────────────────────────────────────────────


def test_upload_uses_generated_names_so_paths_cannot_escape(client: TestClient) -> None:
    blobs = synthetic_series(n=3)
    probe = "traversal-probe-7f3a"
    files = [("files", (f"../../../{probe}-{i}.dcm", b, "application/dicom"))
             for i, b in enumerate(blobs)]
    resp = client.post("/api/studies", files=files)
    assert resp.status_code == 201
    uploads = store.uploads_dir
    for root in (uploads.parent.parent, REPO):
        assert not list(root.rglob(f"{probe}*"))
    study = resp.json()["studies"][0]
    assert study["shape"] == [3, 32, 24] and study["source"] == "upload"
    assert sorted(p.name for p in (uploads / study["id"]).iterdir())[0] == "00000.dcm"


def test_upload_splits_series_and_supports_multiframe(client: TestClient) -> None:
    files = [("files", (f"a{i}", b, "application/octet-stream"))
             for i, b in enumerate(synthetic_series(n=4))]
    files.append(("files", ("enhanced.dcm", synthetic_multiframe(frames=6), "application/dicom")))
    files.append(("files", ("notes.txt", b"not a dicom file", "text/plain")))
    resp = client.post("/api/studies", files=files)
    assert resp.status_code == 201
    shapes = sorted(tuple(s["shape"]) for s in resp.json()["studies"])
    assert shapes == [(4, 32, 24), (6, 16, 16)]
    multiframe = next(s for s in resp.json()["studies"] if s["shape"][0] == 6)
    level, width = multiframe["window"]
    assert client.get(f"/api/studies/{multiframe['id']}/slices/3.png?level={level}"
                      f"&width={width}").status_code == 200


def test_upload_without_dicom_is_rejected(client: TestClient) -> None:
    resp = client.post("/api/studies", files=[("files", ("x.dcm", b"hello", "application/dicom"))])
    assert resp.status_code == 422


def test_uploads_can_be_deleted_but_samples_cannot(client: TestClient) -> None:
    files = [("files", (f"{i}.dcm", b, "application/dicom"))
             for i, b in enumerate(synthetic_series(n=2))]
    study_id = client.post("/api/studies", files=files).json()["studies"][0]["id"]
    assert client.delete(f"/api/studies/{study_id}").status_code == 204
    assert client.get(f"/api/studies/{study_id}").status_code == 404
    assert client.delete("/api/studies/ct-chest").status_code == 403


# ── privacy ──────────────────────────────────────────────────────────────────


def test_tags_hide_identifying_values(client: TestClient) -> None:
    files = [("files", (f"{i}.dcm", b, "application/dicom"))
             for i, b in enumerate(synthetic_series(n=2))]
    study_id = client.post("/api/studies", files=files).json()["studies"][0]["id"]
    tags = {t["keyword"]: t for t in client.get(f"/api/studies/{study_id}/tags").json()}
    assert tags["PatientName"]["hidden"] and tags["PatientName"]["value"] == ""
    assert tags["Modality"]["value"] == "MR"


def test_identifiers_hidden_in_nested_sequences_are_found() -> None:
    ds = Dataset()
    ds.PatientID = "PSEUDO-1"
    ds.PatientName = "PSEUDO-1"
    original = Dataset()
    modified = Dataset()
    modified.PatientName = "Real^Person"
    original.ModifiedAttributesSequence = Sequence([modified])
    ds.OriginalAttributesSequence = Sequence([original])
    assert deid.find_identifiers(ds) == ["PatientName=Real^Person"]


def test_bundled_samples_contain_no_identifiers() -> None:
    files = sorted(f for folder in deid.bundled_series() for f in folder.glob("*.dcm"))
    assert len(files) == 1785
    for path in files:
        assert deid.find_identifiers(pydicom.dcmread(path, stop_before_pixels=True)) == [], path


def test_synthetic_helper_really_contains_a_name() -> None:
    """Guards the test above: the checker must see the name the helper writes."""
    ds = pydicom.dcmread(io.BytesIO(synthetic_series(n=1)[0]))
    assert deid.find_identifiers(ds) == ["PatientName=Doe^Jane"]


def test_morphology_on_a_mask_keeps_reporting_its_area(client: TestClient) -> None:
    chain = [{"algorithm": "percentile_threshold", "params": {"percentile": 92}},
             {"algorithm": "morph_opening", "params": {"radius": 2}}]
    data = client.post("/api/studies/ct-chest/slices/58/process",
                       json={"chain": chain, "level": 40, "width": 400}).json()
    assert data["domain"] == "mask" and 0 < data["extras"]["area_fraction"] < 0.08


def test_volume_endpoint_sends_shape_spacing_and_voxels(client: TestClient) -> None:
    data = client.get("/api/studies/mr-hips/volume").content
    shape = np.frombuffer(data, np.uint32, 3)
    spacing = np.frombuffer(data, np.float32, 3, 12)
    voxels = np.frombuffer(data, np.float16, offset=24)
    assert voxels.size == np.prod(shape) and spacing.min() > 0
    assert voxels.min() >= 0 and voxels.max() == 1
    assert client.get("/api/studies/mr-hips/volume?part=brain").status_code == 422


@pytest.mark.parametrize("view", [
    "volume", "surface?level=100", "planes/axial/0.png?level=1&width=1",
    "projections/axial.png?method=mip&level=1&width=1",
])
def test_radiographs_have_no_volume_views(client: TestClient, view: str) -> None:
    assert client.get("/api/studies/xr-knee").json()["volumetric"] is False
    assert client.get(f"/api/studies/xr-knee/{view}").status_code == 422
