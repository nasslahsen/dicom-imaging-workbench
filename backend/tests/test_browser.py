"""The parts used by the in-browser version: packs and the API without a server."""

from __future__ import annotations

import asyncio
import io
import json
from copy import deepcopy

import numpy as np
import pydicom
import pytest

from app import browser
from app.core import pack
from app.core.studies import store


@pytest.mark.parametrize("study", ["mr-spine", "ct-chest", "xr-shoulder", "mg-breast"])
def test_pack_restores_headers_and_pixels(study: str) -> None:
    folder = store.samples_dir / study
    originals = [pydicom.dcmread(p) for p in sorted(folder.glob("*.dcm"))[:3]]
    restored = [pydicom.dcmread(io.BytesIO(f)) for f in
                pack.unpack(pack.pack(deepcopy(originals)))]
    assert len(restored) == len(originals)
    for before, after in zip(originals, restored, strict=True):
        assert np.array_equal(before.pixel_array, after.pixel_array)
        assert before.get("PixelSpacing") == after.get("PixelSpacing")
        assert before.SeriesInstanceUID == after.SeriesInstanceUID


def test_lighter_copy_keeps_the_size_in_millimetres() -> None:
    path = store.first_file("ct-chest")
    before, after = pydicom.dcmread(path), pack.lighter(pydicom.dcmread(path), 2, 4)
    assert after.pixel_array.shape == (before.Rows // 2, before.Columns // 2)
    assert float(after.PixelSpacing[0]) == pytest.approx(2 * float(before.PixelSpacing[0]))
    assert not np.any(after.pixel_array % 4)
    assert after.pixel_array.mean() == pytest.approx(before.pixel_array.mean(), abs=1)
    assert after.SOPInstanceUID != before.SOPInstanceUID


def test_api_answers_without_a_server() -> None:
    api = browser.create()
    status, kind, body = asyncio.run(browser.call(api, "GET", "/api/algorithms", "", b""))
    assert status == 200 and kind == "application/json" and len(json.loads(body)) == 32
    chain = {"chain": [{"algorithm": "median"}], "level": 40, "width": 400}
    status, _, body = asyncio.run(browser.call(
        api, "POST", "/api/studies/mr-hips/slices/3/process", "application/json",
        json.dumps(chain).encode()))
    assert status == 200 and json.loads(body)
    status, _, _ = asyncio.run(browser.call(api, "GET", "/api/studies/none", "", b""))
    assert status == 404
