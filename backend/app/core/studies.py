"""Where studies live: bundled samples in data/ (read-only) and user uploads in data/uploads/.

Uploaded files are stored under generated names, so a client-supplied filename can
never choose a path. One upload may contain several series; each becomes a study.
"""

from __future__ import annotations

import json
import re
import shutil
import threading
import time
import uuid
from collections import OrderedDict
from collections.abc import Callable, Iterable
from dataclasses import asdict, dataclass, replace
from pathlib import Path
from typing import Any, BinaryIO, Generic, TypeVar

import numpy as np

from app.core.config import settings
from app.core.volume import SeriesError, Volume, group_by_series, load_series
from app.processing.threshold import otsu_threshold

STUDY_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
CHUNK = 1 << 20

K = TypeVar("K")
V = TypeVar("V")


class LRU(Generic[K, V]):
    """A small thread-safe least-recently-used cache; each value is computed only once."""

    def __init__(self, size: int) -> None:
        self.size = size
        self._data: OrderedDict[K, V] = OrderedDict()
        self._lock = threading.Lock()
        self._making: dict[K, threading.Lock] = {}

    def _find(self, key: K) -> tuple[bool, V | None]:
        with self._lock:
            if key not in self._data:
                return False, None
            self._data.move_to_end(key)
            return True, self._data[key]

    def get_or_create(self, key: K, factory: Callable[[], V]) -> V:
        with self._lock:
            making = self._making.setdefault(key, threading.Lock())
        with making:  # other keys stay available while this one is computed
            found, value = self._find(key)
            if found:
                return value  # type: ignore[return-value]
            created = factory()
            with self._lock:
                self._data[key] = created
                while len(self._data) > self.size:
                    self._data.popitem(last=False)
                self._making.pop(key, None)
            return created

    def __contains__(self, key: K) -> bool:
        with self._lock:
            return key in self._data

    def discard(self, predicate: Callable[[K], bool]) -> None:
        with self._lock:
            for key in [k for k in self._data if predicate(k)]:
                del self._data[key]


class StudyNotFound(KeyError):
    pass


class UploadTooLarge(ValueError):
    pass


@dataclass(frozen=True)
class StudyInfo:
    id: str
    source: str  # "sample" | "upload"
    modality: str
    description: str
    body_part: str
    shape: tuple[int, int, int]  # (slices, rows, columns)
    spacing: tuple[float, float, float]  # (slice, row, column) in mm
    plane: str  # acquisition plane of the slices
    window: tuple[float, float]  # default (level, width)
    value_range: tuple[float, float]  # p0.5 … p99.9 of the volume
    surface_level: float  # default iso-value for the 3-D surface
    created: float
    volumetric: bool = True  # False for radiographs
    attribution: dict[str, str] | None = None

    def to_json(self) -> dict[str, Any]:
        return asdict(self)


def _surface_level(volume: Volume) -> float:
    """Bone for CT; for other modalities, Otsu's threshold of the volume (tissue vs air)."""
    if volume.modality == "CT":
        return 250.0
    return otsu_threshold(volume.voxels[:: max(1, volume.shape[0] // 32)])


def _describe(study_id: str, source: str, volume: Volume, created: float,
              attribution: dict[str, str] | None = None) -> StudyInfo:
    sub = volume.voxels[:: max(1, volume.shape[0] // 32)]
    lo, hi = np.percentile(sub, [0.5, 99.9])
    return StudyInfo(
        id=study_id, source=source, modality=volume.modality, description=volume.description,
        body_part=volume.body_part, shape=volume.shape,
        spacing=tuple(round(s, 4) for s in volume.spacing),  # type: ignore[arg-type]
        plane=volume.plane,
        window=(round(volume.window[0], 1), round(volume.window[1], 1)),
        value_range=(round(float(lo), 1), round(float(hi), 1)),
        surface_level=round(_surface_level(volume), 1), created=created,
        volumetric=volume.volumetric, attribution=attribution,
    )


class StudyStore:
    def __init__(self, samples_dir: Path, uploads_dir: Path, cache_size: int) -> None:
        self.samples_dir = samples_dir
        self.uploads_dir = uploads_dir
        self._volumes: LRU[str, Volume] = LRU(cache_size)
        self._infos: dict[str, StudyInfo] = {}
        self._lock = threading.Lock()
        manifest = samples_dir / "manifest.json"
        self._samples: dict[str, dict[str, Any]] = (
            json.loads(manifest.read_text()) if manifest.exists() else {}
        )

    # ── lookup ──────────────────────────────────────────────────────────────

    def _files(self, study_id: str) -> list[Path]:
        if not STUDY_ID.match(study_id):
            raise StudyNotFound(study_id)
        folder = (self.samples_dir if study_id in self._samples else self.uploads_dir) / study_id
        files = sorted(folder.glob("*.dcm"))
        if not files:
            raise StudyNotFound(study_id)
        return files

    def volume(self, study_id: str) -> Volume:
        return self._volumes.get_or_create(study_id, lambda: load_series(self._files(study_id)))

    def is_sample(self, study_id: str) -> bool:
        return study_id in self._samples

    def is_loaded(self, study_id: str) -> bool:
        return study_id in self._volumes

    def first_file(self, study_id: str) -> Path:
        return self._files(study_id)[0]

    def info(self, study_id: str) -> StudyInfo:
        with self._lock:
            if study_id in self._infos:
                return self._infos[study_id]
        if study_id in self._samples:
            meta = self._samples[study_id]
            attribution = {k: meta[k] for k in ("collection", "doi", "license", "patient_id")}
            info = _describe(study_id, "sample", self.volume(study_id), 0.0, attribution)
            # The manifest names the region shown; the header field is often missing or wrong.
            info = replace(info, body_part=meta["body_part"])
        else:
            path = self.uploads_dir / study_id / "study.json"
            if not STUDY_ID.match(study_id) or not path.exists():
                raise StudyNotFound(study_id)
            data = json.loads(path.read_text())
            info = StudyInfo(**{"plane": "axial", **data, "shape": tuple(data["shape"]),
                                "spacing": tuple(data["spacing"]), "window": tuple(data["window"]),
                                "value_range": tuple(data["value_range"])})
        with self._lock:
            self._infos[study_id] = info
        return info

    def all(self) -> list[StudyInfo]:
        samples = [self.info(s) for s in self._samples]
        uploads = []
        if self.uploads_dir.exists():
            for folder in self.uploads_dir.iterdir():
                if (folder / "study.json").exists():
                    uploads.append(self.info(folder.name))
        return samples + sorted(uploads, key=lambda s: s.created, reverse=True)

    def preload(self, infos: Iterable[dict[str, Any]]) -> None:
        """Take descriptions computed earlier, so that listing the samples decodes nothing."""
        with self._lock:
            self._infos.update((data["id"], StudyInfo(**data)) for data in infos)

    # ── uploads ─────────────────────────────────────────────────────────────

    def add_upload(self, files: Iterable[BinaryIO]) -> tuple[list[StudyInfo], list[str]]:
        """Store uploaded files; return the studies created and the reasons for skipped series."""
        incoming = self.uploads_dir / f".incoming-{uuid.uuid4().hex}"
        incoming.mkdir(parents=True)
        try:
            budget = settings.max_upload_mb * CHUNK
            for i, stream in enumerate(files):
                with (incoming / f"{i:05d}.dcm").open("wb") as out:
                    while chunk := stream.read(CHUNK):
                        budget -= len(chunk)
                        if budget < 0:
                            raise UploadTooLarge(f"upload exceeds {settings.max_upload_mb} MB")
                        out.write(chunk)
            groups = group_by_series(sorted(incoming.iterdir()))
            if not groups:
                raise SeriesError("no DICOM image found in the uploaded files")
            created, skipped = [], []
            for paths in groups.values():
                study_id = uuid.uuid4().hex[:12]
                folder = self.uploads_dir / study_id
                folder.mkdir()
                for j, path in enumerate(sorted(paths)):
                    path.rename(folder / f"{j:05d}.dcm")
                try:
                    volume = load_series(sorted(folder.glob("*.dcm")))
                except (SeriesError, ValueError, AttributeError) as exc:
                    shutil.rmtree(folder)
                    skipped.append(str(exc))
                    continue
                info = _describe(study_id, "upload", volume, time.time())
                (folder / "study.json").write_text(json.dumps(info.to_json()))
                self._volumes.get_or_create(study_id, lambda v=volume: v)  # type: ignore[misc]
                created.append(info)
            return created, skipped
        finally:
            shutil.rmtree(incoming, ignore_errors=True)

    def delete(self, study_id: str) -> None:
        if study_id in self._samples:
            raise PermissionError("bundled samples cannot be deleted")
        folder = self.uploads_dir / study_id
        if not STUDY_ID.match(study_id) or not folder.is_dir():
            raise StudyNotFound(study_id)
        shutil.rmtree(folder)
        self._volumes.discard(lambda k: k == study_id)
        with self._lock:
            self._infos.pop(study_id, None)


store = StudyStore(settings.samples_dir, settings.uploads_dir, settings.volume_cache_size)
