"""Hand-written algorithms, checked against scikit-image / SciPy references and against
their defining properties, on the bundled CT and MR slices."""

from __future__ import annotations

import numpy as np
import pytest
from scipy import ndimage
from skimage import exposure, feature, filters, metrics

from app.core import render
from app.processing import compression, contrast, edges, frequency, morphology, threshold
from app.processing import filters as spatial
from app.processing import metrics as ours
from app.processing.common import robust_range


def unit(image: np.ndarray) -> np.ndarray:
    lo, hi = np.percentile(image, [1, 99])
    return render.window(image, (lo + hi) / 2, hi - lo)


def correlation(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.corrcoef(a.ravel(), b.ravel())[0, 1])


# ── cross-checks against reference implementations ───────────────────────────────


def test_otsu_matches_skimage(sample_slice: np.ndarray) -> None:
    ref = filters.threshold_otsu(sample_slice, nbins=1024)
    assert abs(threshold.otsu_threshold(sample_slice) - ref) < 0.005 * np.ptp(sample_slice)


def test_histogram_equalization_matches_skimage(sample_slice: np.ndarray) -> None:
    u = unit(sample_slice)
    out = contrast.histogram_equalization(u)
    # skimage maps through CDF/N; the textbook form used here, (CDF − CDF_min)/(N − CDF_min),
    # also sends the darkest level to 0, so the two agree up to that offset.
    assert correlation(out, exposure.equalize_hist(u, nbins=contrast.BINS)) > 0.995
    # Defining property: above the darkest level, the output is its own CDF, P(I' ≤ v) = v.
    rest = np.sort(out[out > 0])
    levels = np.unique(rest)
    empirical = np.searchsorted(rest, levels, side="right") / rest.size
    assert np.abs(empirical - levels).max() < 1e-4


def test_clahe_matches_skimage(sample_slice: np.ndarray) -> None:
    u = unit(sample_slice)
    grid = 8
    kernel = (u.shape[0] // grid, u.shape[1] // grid)
    # our clip is a multiple of the mean bin count; skimage's is a fraction of the tile area
    ref = exposure.equalize_adapthist(u, kernel_size=kernel, clip_limit=2.5 / contrast.BINS,
                                      nbins=contrast.BINS)
    assert correlation(contrast.clahe(u, 2.5, grid), ref) > 0.97


def test_gaussian_matches_scipy(sample_slice: np.ndarray) -> None:
    out, kernel = spatial.gaussian(sample_slice, 1.7)
    ref = ndimage.gaussian_filter(sample_slice, 1.7, truncate=3.0, mode="reflect")
    assert np.abs(out - ref).max() < 1e-3 * np.ptp(sample_slice)
    assert kernel.sum() == pytest.approx(1.0)


def test_bilateral_matches_skimage(mr_slice: np.ndarray) -> None:
    from skimage.restoration import denoise_bilateral

    u = unit(mr_slice).astype(np.float64)
    sigma_r_pct = 10
    ours_ = spatial.bilateral(u, 1.5, sigma_r_pct)
    ref = denoise_bilateral(u, sigma_color=sigma_r_pct / 100 * robust_range(u),
                            sigma_spatial=1.5, win_size=7, mode="reflect", bins=100000)
    assert correlation(ours_, ref) > 0.995


def test_canny_matches_skimage(sample_slice: np.ndarray) -> None:
    ours_, steps = edges.canny(sample_slice, 1.5, 8, 20)
    peak = dict(steps)["non_maximum_suppression"].max()
    # skimage uses the unnormalised Sobel kernel (8× ours) on the same smoothed image.
    ref = feature.canny(sample_slice, sigma=1.5, low_threshold=0.08 * peak * 8,
                        high_threshold=0.20 * peak * 8, mode="reflect")
    tolerance = ndimage.binary_dilation
    precision = (ours_ & tolerance(ref)).sum() / max(ours_.sum(), 1)
    recall = (ref & tolerance(ours_)).sum() / max(ref.sum(), 1)
    assert precision > 0.9 and recall > 0.9


def test_psnr_and_ssim_match_skimage(sample_slice: np.ndarray) -> None:
    noisy = sample_slice + np.random.default_rng(0).normal(0, 20, sample_slice.shape)
    data_range = float(np.ptp(sample_slice))
    assert ours.psnr(sample_slice, noisy, data_range) == pytest.approx(
        metrics.peak_signal_noise_ratio(sample_slice, noisy, data_range=data_range), abs=1e-6)
    ref = metrics.structural_similarity(sample_slice, noisy, data_range=data_range,
                                        gaussian_weights=True, sigma=1.5,
                                        use_sample_covariance=False)
    assert ours.ssim(sample_slice, noisy, data_range) == pytest.approx(ref, abs=1e-4)


# ── defining properties ────────────────────────────────────────────────────────


def test_perona_malik_has_zero_flux_borders() -> None:
    image = np.zeros((64, 64), np.float32)
    image[:, -3:] = 10  # a weak edge on the right must not leak into the left border
    out = spatial.perona_malik(image, 30, kappa_pct=50, step=0.2)
    assert np.allclose(out[:, :20], 0, atol=1e-3)
    assert out.sum() == pytest.approx(image.sum(), rel=1e-4)  # diffusion conserves mass


def test_frequency_lowpass_and_highpass_are_complementary(mr_slice: np.ndarray) -> None:
    low, _ = frequency.fft_filter(mr_slice, "lowpass", 0, 0.2, order=2)
    high, _ = frequency.fft_filter(mr_slice, "highpass", 0.2, 1, order=2)
    assert np.allclose(low + high, mr_slice, atol=1e-2 * robust_range(mr_slice))


def test_frequency_lowpass_passing_everything_is_identity(ct_slice: np.ndarray) -> None:
    out, _ = frequency.fft_filter(ct_slice, "lowpass", 0, 2.0, order=0)
    assert np.allclose(out, ct_slice, atol=1e-2)


def test_haar_is_orthonormal_and_invertible(mr_slice: np.ndarray) -> None:
    image = mr_slice[:512, :512].astype(np.float64)
    coeffs = compression.haar_forward(image, 3)
    assert np.sum(coeffs**2) == pytest.approx(np.sum(image**2), rel=1e-9)  # Parseval
    assert np.allclose(compression.haar_inverse(coeffs, 3), image)
    full, extras, _ = compression.haar_wavelet(mr_slice, 3, 100)
    assert np.allclose(full, mr_slice, atol=1e-2) and extras["kept_fraction"] > 0.4


def test_compression_quality_is_monotonic(ct_slice: np.ndarray) -> None:
    rng = float(np.ptp(ct_slice))
    psnr = [ours.psnr(ct_slice, compression.jpeg_dct(ct_slice, q)[0], rng) for q in (5, 25, 75, 95)]
    assert psnr == sorted(psnr) and psnr[-1] > 45
    exact, extras = compression.svd(ct_slice, 512)
    assert np.allclose(exact, ct_slice, atol=1e-2)
    _, extras = compression.svd(ct_slice, 20)
    assert extras["coefficient_ratio"] == pytest.approx(512 * 512 / (20 * 1025))


def test_morphology_duality_and_ordering(mr_slice: np.ndarray) -> None:
    image = mr_slice.astype(np.float32)
    assert np.allclose(morphology.morphology(image, "erosion", 2),
                       -morphology.morphology(-image, "dilation", 2))
    opened = morphology.morphology(image, "opening", 2)
    closed = morphology.morphology(image, "closing", 2)
    assert np.all(opened <= image + 1e-4) and np.all(closed >= image - 1e-4)


def test_marr_hildreth_finds_a_step_edge() -> None:
    image = np.zeros((40, 40), np.float32)
    image[:, 20:] = 100
    found, _ = edges.marr_hildreth(image, 1.5, 10)
    columns = np.unique(np.nonzero(found)[1])
    assert set(columns) <= {19, 20}
