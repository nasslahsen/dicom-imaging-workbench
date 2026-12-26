from __future__ import annotations

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.processing.registry import Context, Domain, parse_chain, run_chain
from app.processing.selection import Selection, rasterize, region

CTX = Context(window=(500.0, 1000.0), pixel_mm=(0.5, 0.5))


@pytest.fixture
def disks() -> np.ndarray:
    """Two bright disks of radius 20 on a dark background, apart from each other."""
    y, x = np.mgrid[:200, :300]
    image = np.zeros((200, 300), np.float32)
    for cx in (80, 220):
        image[(x - cx) ** 2 + (y - 100) ** 2 <= 20**2] = 1000
    return image


def test_rectangle_covers_the_expected_pixels(disks: np.ndarray) -> None:
    weight = rasterize(Selection("rectangle", ((0.6, 0.75), (0.2, 0.25))), disks)
    assert weight.sum() == 120 * 100
    assert weight[50:150, 60:180].all()


def test_ellipse_and_lasso_areas_match_geometry(disks: np.ndarray) -> None:
    ellipse = rasterize(Selection("ellipse", ((0.2, 0.2), (0.8, 0.8))), disks)
    assert ellipse.sum() == pytest.approx(np.pi * 90 * 60, rel=0.01)
    triangle = rasterize(Selection("lasso", ((0.1, 0.1), (0.9, 0.1), (0.5, 0.9))), disks)
    assert triangle.sum() == pytest.approx(240 * 160 / 2, rel=0.02)


def test_growing_stays_on_the_connected_disk(disks: np.ndarray) -> None:
    weight = rasterize(Selection("grow", ((80 / 300, 0.5),), tolerance=0.4), disks)
    assert weight.sum() == pytest.approx(np.pi * 20**2, rel=0.05)
    assert not weight[:, 150:].any()


def test_inverting_and_feathering(disks: np.ndarray) -> None:
    box = ((0.25, 0.25), (0.75, 0.75))
    plain = rasterize(Selection("rectangle", box), disks)
    inverted = rasterize(Selection("rectangle", box, inverted=True), disks)
    np.testing.assert_array_equal(plain + inverted, 1)
    soft = rasterize(Selection("rectangle", box, feather=5), disks)
    assert 0.4 < soft[100, 75] < 0.6 and soft[100, 150] == pytest.approx(1)


def test_region_statistics_and_outline(disks: np.ndarray) -> None:
    result = region(Selection("rectangle", ((0.2, 0.25), (0.6, 0.75))), disks, (0.5, 0.5))
    inside = disks[50:150, 60:180]
    assert result["stats"]["area_mm2"] == 120 * 100 * 0.25
    assert result["stats"]["mean"] == pytest.approx(inside.mean(), abs=0.01)
    assert result["stats"]["sd"] == pytest.approx(inside.std(), abs=0.01)
    outline = np.array(result["outlines"][0])
    np.testing.assert_allclose(outline.min(0), (0.2, 0.25), atol=0.003)
    np.testing.assert_allclose(outline.max(0), (0.6, 0.75), atol=0.003)


def test_opacity_mixes_in_scanner_units(ct_slice: np.ndarray) -> None:
    step = {"algorithm": "gaussian", "params": {"sigma": 3}}
    full = run_chain(ct_slice, parse_chain([step]), CTX)[0]
    half = run_chain(ct_slice, parse_chain([{**step, "opacity": 0.5}]), CTX)[0]
    none = run_chain(ct_slice, parse_chain([{**step, "opacity": 0}]), CTX)[0]
    assert half.domain is Domain.RAW
    np.testing.assert_allclose(half.image, (ct_slice + full.image) / 2, atol=0.01)
    np.testing.assert_allclose(none.image, ct_slice)


def test_a_masked_step_leaves_the_rest_untouched(ct_slice: np.ndarray) -> None:
    selection = Selection("rectangle", ((0.25, 0.25), (0.75, 0.75)))
    weight = rasterize(selection, ct_slice) > 0
    chain = [{"algorithm": "gaussian", "params": {"sigma": 3}, "selection": selection}]
    out = run_chain(ct_slice, parse_chain(chain), CTX)[0]
    np.testing.assert_array_equal(out.image[~weight], ct_slice[~weight])
    assert np.abs(out.image[weight] - ct_slice[weight]).max() > 1


def test_a_mask_is_cut_to_the_selection(disks: np.ndarray) -> None:
    left = Selection("rectangle", ((0, 0), (0.5, 1)))
    out = run_chain(disks, parse_chain([{"algorithm": "otsu", "selection": left}]), CTX)[0]
    assert out.domain is Domain.MASK and not out.image[:, 150:].any()
    assert out.extras["area_mm2"] == pytest.approx((disks[:, :150] > 0).sum() * 0.25)


def test_edges_over_the_original_are_display_intensities(ct_slice: np.ndarray) -> None:
    out = run_chain(ct_slice, parse_chain([{"algorithm": "canny", "opacity": 0.5}]), CTX)[0]
    assert out.domain is Domain.UNIT and out.image.min() >= 0 and out.image.max() <= 1


def test_region_endpoint(client: TestClient) -> None:
    url = "/api/studies/ct-chest/slices/50/region"
    body = {"shape": "grow", "points": [[0.3, 0.5]], "tolerance": 0.1}
    data = client.post(url, json=body).json()
    assert -950 < data["stats"]["mean"] < -700  # lung
    assert data["stats"]["area_mm2"] > 5000 and data["outlines"]
    assert client.post(url, json={"shape": "lasso", "points": [[0, 0]]}).status_code == 422
    assert client.post(url, json={"shape": "star", "points": [[0, 0]]}).status_code == 422


def test_process_accepts_opacity_and_selection(client: TestClient) -> None:
    step = {"algorithm": "sobel", "opacity": 0.6,
            "selection": {"shape": "ellipse", "points": [[0.2, 0.2], [0.8, 0.8]], "feather": 4}}
    body = {"chain": [step], "level": 40, "width": 400}
    url = "/api/studies/ct-chest/slices/50/process"
    assert client.post(url, json=body).json()["domain"] == "unit"
    assert client.post(url, json={**body, "chain": [{**step, "opacity": 2}]}).status_code == 422
