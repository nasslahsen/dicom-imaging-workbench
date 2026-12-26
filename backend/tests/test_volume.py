"""Series loading, geometry and whole-volume operations."""

from __future__ import annotations

import io
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pydicom
import pytest

from app.core.studies import LRU, store
from app.core.volume import load_series
from app.processing import volume as vol
from app.processing.brain import BrainNotFound, extract_brain
from tests.conftest import dicom_bytes, synthetic_multiframe, synthetic_series


def write(tmp_path: Path, blobs: list[bytes]) -> list[Path]:
    paths = []
    for i, blob in enumerate(blobs):
        path = tmp_path / f"{i}.dcm"
        path.write_bytes(blob)
        paths.append(path)
    return paths


def test_slices_are_sorted_by_position_not_instance_number(tmp_path: Path) -> None:
    volume = load_series(write(tmp_path, synthetic_series(n=4, spacing=2.5)))
    assert volume.shape == (4, 32, 24)
    assert [int(v) for v in volume.voxels[:, 0, 0]] == [100, 200, 300, 400]
    assert volume.spacing == (2.5, 0.5, 0.5)


def test_multiframe_objects_load_as_volumes(tmp_path: Path) -> None:
    volume = load_series(write(tmp_path, [synthetic_multiframe(frames=5, spacing=3.0)]))
    assert volume.shape == (5, 16, 16)
    assert [int(v) for v in volume.voxels[:, 0, 0]] == [10, 20, 30, 40, 50]
    assert volume.spacing[0] == pytest.approx(3.0)


def test_samples_have_physical_geometry() -> None:
    ct, mr = store.volume("ct-chest"), store.volume("mr-brain-t2")
    assert ct.shape == (101, 512, 512) and ct.spacing == pytest.approx((3.0, 0.6348, 0.6348),
                                                                       abs=1e-3)
    assert mr.shape == (192, 256, 256) and mr.spacing[0] == pytest.approx(1.0, abs=1e-3)
    assert ct.voxels.min() < -900  # rescaled to Hounsfield units (air ≈ −1000)


@pytest.mark.parametrize("plane,axis", [("axial", 0), ("coronal", 1), ("sagittal", 2)])
def test_projections_reduce_along_the_requested_axis(plane: vol.Plane, axis: int) -> None:
    rng = np.random.default_rng(1)
    voxels = rng.random((6, 7, 8)).astype(np.float32)
    for method, reducer in (("mip", np.max), ("minip", np.min), ("mean", np.mean)):
        expected = reducer(voxels, axis=axis)
        result = vol.project(voxels, plane, method)  # type: ignore[arg-type]
        assert np.allclose(result, expected if plane == "axial" else expected[::-1])


def test_thick_slab_is_centred_on_the_current_slice() -> None:
    voxels = np.zeros((20, 4, 4), np.float32)
    voxels[3] = 9  # far from slice 12: only the full projection sees it
    voxels[11] = 7
    assert vol.project(voxels, "axial", "mip", center=12, slab=4).max() == 7
    assert vol.project(voxels, "axial", "mip").max() == 9


def test_reformats_put_the_first_slice_at_the_bottom() -> None:
    voxels = np.arange(3, dtype=np.float32)[:, None, None] * np.ones((3, 4, 5), np.float32)
    coronal = vol.reformat(voxels, "coronal", 2)
    assert coronal.shape == (3, 5) and coronal[-1, 0] == 0 and coronal[0, 0] == 2


def test_surface_is_a_closed_bone_mesh_in_millimetres() -> None:
    ct = store.volume("ct-chest")
    verts, faces = vol.surface(ct.voxels, ct.spacing, 250)
    assert len(faces) > 10_000 and faces.max() < len(verts)
    extent = verts.max(axis=0) - verts.min(axis=0)
    assert 250 < extent[0] < 400  # chest width in mm, not voxels


# Direction cosines of the rows and columns, and the plane they define.
SCANS = {
    "axial": ([1, 0, 0, 0, 1, 0], [0, 0, 1]),
    "axial, seen from the head": ([-1, 0, 0, 0, 1, 0], [0, 0, -1]),
    "coronal": ([1, 0, 0, 0, 0, -1], [0, 1, 0]),
    "sagittal": ([0, 1, 0, 0, 0, -1], [-1, 0, 0]),
}


@pytest.mark.parametrize("name", SCANS)
def test_any_acquisition_plane_lands_on_the_patient_axes(tmp_path: Path, name: str) -> None:
    """The same landmark, scanned in any plane, ends at the same place in the body."""
    iop, step = SCANS[name]
    size, landmark = 8, np.array([5, 2, 6])  # voxel (left, posterior, superior), 1 mm apart
    blobs = []
    for blob_index, blob in enumerate(synthetic_series(n=size, rows=size, cols=size)):
        ds = pydicom.dcmread(io.BytesIO(blob))
        across, down = np.array(iop[:3]), np.array(iop[3:])
        # First voxel of the slice: the corner from which every direction stays inside 0..7.
        corner = np.where(across + down + np.array(step) < 0, size - 1, 0)
        origin = corner + blob_index * np.array(step)
        pixels = np.zeros((size, size), np.uint16)
        for r in range(size):
            for c in range(size):
                pixels[r, c] = 1000 * np.array_equal(origin + r * down + c * across, landmark)
        ds.ImageOrientationPatient, ds.ImagePositionPatient = iop, [int(v) for v in origin]
        ds.PixelSpacing, ds.PixelData = [1, 1], pixels.tobytes()
        blobs.append(dicom_bytes(ds))
    volume = load_series(write(tmp_path, blobs))
    assert volume.plane == name.split(",")[0]
    assert np.argwhere(volume.body == 1000).tolist() == [[6, 2, 5]]
    assert volume.body_spacing == (1, 1, 1)


@pytest.mark.parametrize(
    "window, kept", [((100, 200), True), ((5, 10), False), ((5000, 9000), False)]
)
def test_a_window_that_hides_the_tissue_is_ignored(
    tmp_path: Path, window: tuple[int, int], kept: bool
) -> None:
    blobs = []
    for blob in synthetic_series(n=3):
        ds = pydicom.dcmread(io.BytesIO(blob))
        ds.WindowCenter, ds.WindowWidth = window
        ds.PixelData = np.linspace(0, 200, ds.Rows * ds.Columns).astype(np.uint16).tobytes()
        blobs.append(dicom_bytes(ds))
    volume = load_series(write(tmp_path, blobs))
    assert (volume.window == window) is kept
    assert volume.window[0] + volume.window[1] / 2 == pytest.approx(200, abs=5)


def test_surface_leaves_out_isolated_specks() -> None:
    voxels = np.zeros((40, 40, 40), np.float32)
    voxels[10:30, 10:30, 10:30] = 1000
    alone, _ = vol.surface(voxels, (1.0, 1.0, 1.0), 500)
    voxels[2:4, 2:4, 2:4] = 1000
    with_speck, _ = vol.surface(voxels, (1.0, 1.0, 1.0), 500)
    assert len(with_speck) == len(alone)


def test_int16_storage_keeps_every_value() -> None:
    volume = store.volume("ct-chest")
    assert volume.voxels.dtype == np.int16
    assert volume.slice(3).dtype == np.float32


def test_texture_empties_the_couch_but_keeps_the_air_in_the_patient() -> None:
    hu = np.full((20, 60, 60), -1000, np.float32)
    hu[:, 15:40, 15:45] = 40  # patient
    hu[:, 24:30, 26:34] = -900  # lung
    hu[:, 41:42, 5:55] = 200  # couch, one voxel below the skin
    values, spacing = vol.texture(hu, (2.0, 2.0, 2.0), ct=True, top=0)
    back = values.astype(np.float32) * 2500 - 1000
    assert values.dtype == np.float16 and spacing == (2.0, 2.0, 2.0)
    assert abs(back[10, 20, 20] - 40) < 2
    assert abs(back[10, 27, 30] + 900) < 2
    assert back[10, 41, 8] < -990


def test_texture_averages_large_volumes_and_keeps_their_size_in_mm() -> None:
    voxels = np.ones((40, 60, 80), np.float32)
    values, spacing = vol.texture(voxels, (1.0, 0.5, 0.5), ct=False, top=2, isolate=False,
                                  max_voxels=30_000)
    assert values.size <= 30_000 and np.allclose(values, 0.5)
    assert [n * s for n, s in zip(values.shape, spacing, strict=True)] == [40, 30, 40]


def test_brain_is_separated_from_the_scalp() -> None:
    volume = store.volume("mr-brain-7t")
    brain = extract_brain(volume.body, volume.body_spacing)
    cm3 = float((brain > 0.4).sum() * np.prod(volume.body_spacing)) / 1000
    assert 900 < cm3 < 1500  # the usual size of an adult brain
    extent = [n * s for n, s in zip(brain.shape, volume.body_spacing, strict=True)]
    assert extent[1] < 200 and extent[2] < 160  # shorter and narrower than the head


def test_brain_extraction_refuses_other_scans() -> None:
    volume = store.volume("mr-hips")
    with pytest.raises(BrainNotFound):
        extract_brain(volume.body, volume.body_spacing)


def test_radiographs_are_images_not_volumes() -> None:
    skull = store.volume("xr-skull")
    assert not skull.volumetric and store.volume("ct-chest").volumetric
    level, width = skull.window
    dark, bright = np.percentile(skull.voxels, [5, 95])
    assert level - width / 2 <= dark and bright <= level + width / 2


def test_monochrome1_is_shown_with_bone_bright(tmp_path: Path) -> None:
    ds = pydicom.dcmread(store.first_file("xr-shoulder"))
    pixels = ds.pixel_array
    ds.PhotometricInterpretation = "MONOCHROME1"
    ds.PixelData = (pixels.max() - pixels).astype(pixels.dtype).tobytes()
    ds.save_as(tmp_path / "x.dcm")
    assert np.array_equal(load_series([tmp_path / "x.dcm"]).voxels[0], pixels)


def test_cache_computes_a_value_once_for_simultaneous_requests() -> None:
    cache: LRU[str, int] = LRU(2)
    calls: list[int] = []

    def slow() -> int:
        calls.append(1)
        time.sleep(0.05)
        return 7

    with ThreadPoolExecutor(8) as pool:
        values = list(pool.map(lambda _: cache.get_or_create("a", slow), range(8)))
    assert values == [7] * 8 and len(calls) == 1
