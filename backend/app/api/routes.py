"""HTTP API. Handlers are plain `def` functions: FastAPI runs them in its threadpool,
so a long computation never blocks the event loop or other requests."""

from __future__ import annotations

from typing import Annotated, Any, Literal, get_args

import pydicom
from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.core import deid, service
from app.core.config import settings
from app.core.render import COLORMAPS
from app.core.studies import StudyNotFound, UploadTooLarge, store
from app.core.volume import SeriesError
from app.processing.brain import BrainNotFound
from app.processing.registry import ALGORITHMS, parse_chain
from app.processing.selection import Selection, Shape
from app.processing.volume import Plane, Projection

router = APIRouter(prefix="/api")

Colormap = Literal["gray", "bone", "hot", "viridis", "inferno"]
assert set(get_args(Colormap)) == set(COLORMAPS)
PNG: dict[int | str, dict[str, Any]] = {200: {"content": {"image/png": {}}}}


def _display(level: float, width: float, colormap: str) -> service.Display:
    return service.Display(level=level, width=max(width, 1e-3), colormap=colormap)


def _png(data: bytes) -> Response:
    return Response(data, media_type="image/png", headers={"Cache-Control": "no-store"})


def _study(study_id: str) -> dict[str, Any]:
    try:
        return store.info(study_id).to_json()
    except StudyNotFound as exc:
        raise HTTPException(404, f"study {study_id!r} not found") from exc


@router.get("/health", tags=["system"])
def health() -> dict[str, str]:
    return {"status": "ok", "app": settings.app_name}


# ── studies ──────────────────────────────────────────────────────────────────


@router.get("/studies", tags=["studies"])
def list_studies() -> list[dict[str, Any]]:
    return [s.to_json() for s in store.all()]


@router.post("/studies", status_code=201, tags=["studies"])
def upload(files: Annotated[list[UploadFile], File()]) -> dict[str, Any]:
    """Upload DICOM files (any names; one or several series)."""
    try:
        created, skipped = store.add_upload(f.file for f in files)
    except UploadTooLarge as exc:
        raise HTTPException(413, str(exc)) from exc
    except SeriesError as exc:
        raise HTTPException(422, str(exc)) from exc
    if not created:
        raise HTTPException(422, "; ".join(skipped) or "no usable series")
    return {"studies": [s.to_json() for s in created], "skipped": skipped}


@router.get("/studies/{study_id}", tags=["studies"])
def get_study(study_id: str) -> dict[str, Any]:
    return _study(study_id)


@router.delete("/studies/{study_id}", status_code=204, tags=["studies"])
def delete_study(study_id: str) -> Response:
    try:
        store.delete(study_id)
    except StudyNotFound as exc:
        raise HTTPException(404, f"study {study_id!r} not found") from exc
    except PermissionError as exc:
        raise HTTPException(403, str(exc)) from exc
    return Response(status_code=204)


@router.get("/studies/{study_id}/tags", tags=["studies"])
def tags(study_id: str) -> list[dict[str, str | bool]]:
    """Header of the first file; identifying values are hidden."""
    _study(study_id)
    ds = pydicom.dcmread(store.first_file(study_id), stop_before_pixels=True)
    return deid.public_tags(ds)


@router.get("/studies/{study_id}/slices/{index}.png", responses=PNG, tags=["views"])
def slice_png(study_id: str, index: int, level: float, width: float,
              colormap: Colormap = "gray") -> Response:
    _study(study_id)
    return _png(service.slice_png(study_id, index, _display(level, width, colormap)))


def _volume(study_id: str) -> dict[str, Any]:
    info = _study(study_id)
    if not info["volumetric"]:
        raise HTTPException(422, "radiographs have no volume to reformat")
    return info


@router.get("/studies/{study_id}/planes/{plane}/{index}.png", responses=PNG, tags=["views"])
def plane_png(study_id: str, plane: Plane, index: int, level: float, width: float,
              colormap: Colormap = "gray") -> Response:
    _volume(study_id)
    return _png(service.plane_png(study_id, plane, index, _display(level, width, colormap)))


@router.get("/studies/{study_id}/projections/{plane}.png", responses=PNG, tags=["views"])
def projection_png(study_id: str, plane: Plane, method: Projection, level: float,
                   width: float, colormap: Colormap = "gray",
                   center: int | None = None,
                   slab_mm: Annotated[float | None, Query(gt=0, le=500)] = None) -> Response:
    _volume(study_id)
    return _png(service.projection_png(study_id, plane, method, center, slab_mm,
                                       _display(level, width, colormap)))


@router.get("/studies/{study_id}/surface", tags=["views"],
            responses={200: {"content": {"application/octet-stream": {}}}})
def surface(study_id: str, level: float) -> Response:
    """Marching-cubes iso-surface (binary mesh, see `service.surface_mesh`)."""
    info = _volume(study_id)
    lo, hi = info["value_range"]
    if not lo < level < hi:
        raise HTTPException(422, f"level must lie within the volume range ({lo}, {hi})")
    return Response(service.surface_mesh(study_id, level), media_type="application/octet-stream")


@router.get("/studies/{study_id}/volume", tags=["views"],
            responses={200: {"content": {"application/octet-stream": {}}}})
def volume(study_id: str, part: service.Part = "all") -> Response:
    """Voxels for ray casting in the browser (binary, see `service.volume_texture`)."""
    _volume(study_id)
    try:
        data = service.volume_texture(study_id, part)
    except BrainNotFound as exc:
        raise HTTPException(422, str(exc)) from exc
    return Response(data, media_type="application/octet-stream")


# ── processing ───────────────────────────────────────────────────────────────


@router.get("/algorithms", tags=["processing"])
def algorithms() -> list[dict[str, Any]]:
    return [
        {"id": a.id, "category": a.category, "library": a.library,
         "params": [{"key": p.key, "default": p.default, "min": p.min, "max": p.max,
                     "step": p.step, "unit": p.unit} for p in a.params]}
        for a in ALGORITHMS.values()
    ]


Fraction = Annotated[float, Field(ge=-1, le=2)]  # of the image size; may start outside it


class SelectionBody(BaseModel):
    shape: Shape
    points: list[tuple[Fraction, Fraction]] = Field(min_length=1, max_length=2000)
    tolerance: float = Field(0.1, ge=0, le=1)
    feather: float = Field(0, ge=0, le=50)
    inverted: bool = False

    def parse(self) -> Selection:
        try:
            return Selection(self.shape, tuple(self.points), self.tolerance, self.feather,
                             self.inverted)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc


class ChainStep(BaseModel):
    algorithm: str
    params: dict[str, float] = Field(default_factory=dict)
    opacity: float = Field(1, ge=0, le=1)
    selection: SelectionBody | None = None


class ProcessRequest(BaseModel):
    chain: list[ChainStep]
    level: float
    width: float = Field(gt=0)
    colormap: Colormap = "gray"


@router.post("/studies/{study_id}/slices/{index}/process", tags=["processing"])
def process(study_id: str, index: int, body: ProcessRequest) -> dict[str, Any]:
    """Apply a chain of algorithms to one slice, starting from the raw pixels."""
    _study(study_id)
    try:
        steps = parse_chain([
            {**s.model_dump(exclude={"selection"}),
             "selection": s.selection and s.selection.parse()}
            for s in body.chain
        ])
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return service.process_slice(study_id, index, steps,
                                 _display(body.level, body.width, body.colormap))


@router.post("/studies/{study_id}/slices/{index}/region", tags=["processing"])
def region(study_id: str, index: int, body: SelectionBody) -> dict[str, Any]:
    """Outline, area and intensity statistics of a selection on the untouched slice."""
    _study(study_id)
    return service.region_stats(study_id, index, body.parse())
