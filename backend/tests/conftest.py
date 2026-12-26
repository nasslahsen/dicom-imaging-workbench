from __future__ import annotations

import io
from collections.abc import Iterator
from pathlib import Path

import numpy as np
import pydicom
import pytest
from fastapi.testclient import TestClient
from pydicom.dataset import Dataset, FileDataset, FileMetaDataset
from pydicom.sequence import Sequence
from pydicom.uid import ExplicitVRLittleEndian, MRImageStorage, generate_uid

from app.core.studies import store
from app.main import app


@pytest.fixture(scope="session")
def ct_slice() -> np.ndarray:
    volume = store.volume("ct-chest")
    return volume.slice(volume.shape[0] // 2)


@pytest.fixture(scope="session")
def mr_slice() -> np.ndarray:
    volume = store.volume("mr-brain-t2")
    return volume.slice(volume.shape[0] // 2)


@pytest.fixture(params=["ct", "mr"])
def sample_slice(request: pytest.FixtureRequest, ct_slice: np.ndarray, mr_slice: np.ndarray
                 ) -> np.ndarray:
    return ct_slice if request.param == "ct" else mr_slice


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    monkeypatch.setattr(store, "uploads_dir", tmp_path / "uploads")
    with TestClient(app) as c:
        yield c


def _base(rows: int, cols: int, series_uid: str) -> FileDataset:
    meta = FileMetaDataset()
    meta.MediaStorageSOPClassUID = MRImageStorage
    meta.MediaStorageSOPInstanceUID = generate_uid()
    meta.TransferSyntaxUID = ExplicitVRLittleEndian
    ds = FileDataset("", Dataset(), file_meta=meta, preamble=b"\0" * 128)
    ds.SOPClassUID = meta.MediaStorageSOPClassUID
    ds.SOPInstanceUID = meta.MediaStorageSOPInstanceUID
    ds.StudyInstanceUID = generate_uid()
    ds.SeriesInstanceUID = series_uid
    ds.Modality = "MR"
    ds.SeriesDescription = "synthetic"
    ds.PatientName = "Doe^Jane"
    ds.PatientID = "SYNTH-1"
    ds.Rows, ds.Columns = rows, cols
    ds.SamplesPerPixel = 1
    ds.PhotometricInterpretation = "MONOCHROME2"
    ds.BitsAllocated = ds.BitsStored = 16
    ds.HighBit = 15
    ds.PixelRepresentation = 0
    ds.PixelSpacing = [0.5, 0.5]
    ds.ImageOrientationPatient = [1, 0, 0, 0, 1, 0]
    return ds


def dicom_bytes(ds: Dataset) -> bytes:
    buf = io.BytesIO()
    pydicom.dcmwrite(buf, ds, enforce_file_format=True)
    return buf.getvalue()


def synthetic_series(n: int = 4, rows: int = 32, cols: int = 24, spacing: float = 2.5,
                     shuffle: bool = True) -> list[bytes]:
    """Single-frame files whose z positions are deliberately written out of order."""
    series_uid = generate_uid()
    order = list(range(n))[::-1] if shuffle else list(range(n))
    files = []
    for k in order:
        ds = _base(rows, cols, series_uid)
        ds.InstanceNumber = n - k  # disagrees with the geometry on purpose
        ds.ImagePositionPatient = [0, 0, k * spacing]
        ds.PixelData = np.full((rows, cols), 100 * (k + 1), np.uint16).tobytes()
        files.append(dicom_bytes(ds))
    return files


def synthetic_multiframe(frames: int = 5, rows: int = 16, cols: int = 16,
                         spacing: float = 3.0) -> bytes:
    ds = _base(rows, cols, generate_uid())
    ds.NumberOfFrames = frames
    per_frame = []
    for k in range(frames):
        item = Dataset()
        position = Dataset()
        position.ImagePositionPatient = [0, 0, (frames - 1 - k) * spacing]  # reversed
        item.PlanePositionSequence = Sequence([position])
        per_frame.append(item)
    ds.PerFrameFunctionalGroupsSequence = Sequence(per_frame)
    pixels = np.stack([np.full((rows, cols), 10 * (frames - k), np.uint16) for k in range(frames)])
    ds.PixelData = pixels.tobytes()
    return dicom_bytes(ds)
