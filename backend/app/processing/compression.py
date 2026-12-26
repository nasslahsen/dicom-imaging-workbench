"""Lossy compression schemes, each returning the reconstruction and what it kept.

"Coefficient ratio" = values in the original ÷ values stored. It ignores entropy coding,
so it measures how sparse each representation is, not a file size.
"""

from __future__ import annotations

from typing import Any

import numpy as np
from scipy.fft import dctn, idctn

from app.processing.common import as_float

# JPEG (ITU-T T.81, Annex K) luminance quantisation table.
JPEG_LUMA = np.array([
    [16, 11, 10, 16, 24, 40, 51, 61], [12, 12, 14, 19, 26, 58, 60, 55],
    [14, 13, 16, 24, 40, 57, 69, 56], [14, 17, 22, 29, 51, 87, 80, 62],
    [18, 22, 37, 56, 68, 109, 103, 77], [24, 35, 55, 64, 81, 104, 113, 92],
    [49, 64, 78, 87, 103, 121, 120, 101], [72, 92, 95, 98, 112, 100, 103, 99],
], np.float64)


def svd(image: np.ndarray, rank: int) -> tuple[np.ndarray, dict[str, Any]]:
    """Best rank-k approximation (Eckart-Young): I_k = U_k Σ_k V_kᵀ."""
    img = as_float(image).astype(np.float64)
    u, s, vt = np.linalg.svd(img, full_matrices=False)
    k = int(np.clip(rank, 1, s.size))
    recon = (u[:, :k] * s[:k]) @ vt[:k]
    m, n = img.shape
    energy = float(np.sum(s[:k] ** 2) / np.sum(s**2))
    extras: dict[str, Any] = {
        "coefficient_ratio": m * n / (k * (m + n + 1)),
        "energy_kept": energy,
        "singular_values": (s[: min(s.size, 128)] / s[0]).round(5).tolist(),
        "rank": k,
    }
    return recon.astype(np.float32), extras


def _quality_table(quality: float) -> np.ndarray:
    """IJG scaling of the base table: q < 50 → 5000/q %, otherwise 200 − 2q %."""
    q = float(np.clip(quality, 1, 100))
    scale = 5000 / q if q < 50 else 200 - 2 * q
    return np.clip(np.floor((JPEG_LUMA * scale + 50) / 100), 1, 255)


def _blocks(a: np.ndarray, n: int) -> np.ndarray:
    rows, cols = a.shape
    return a.reshape(rows // n, n, cols // n, n).swapaxes(1, 2)


def _unblocks(b: np.ndarray) -> np.ndarray:
    by, bx, n, _ = b.shape
    return b.swapaxes(1, 2).reshape(by * n, bx * n)


def jpeg_dct(image: np.ndarray, quality: float) -> tuple[np.ndarray, dict[str, Any],
                                                          list[tuple[str, np.ndarray]]]:
    """JPEG's lossy core: 8×8 block DCT-II, quantisation by the scaled luminance table,
    dequantisation and inverse DCT. Intensities are first mapped to 0…255 as JPEG expects."""
    img = as_float(image).astype(np.float64)
    lo, hi = float(img.min()), float(img.max())
    span = max(hi - lo, 1e-9)
    rows, cols = img.shape
    padded = np.pad((img - lo) / span * 255 - 128, ((0, -rows % 8), (0, -cols % 8)), mode="edge")
    table = _quality_table(quality)
    coeffs = dctn(_blocks(padded, 8), axes=(-2, -1), norm="ortho")
    quantised = np.round(coeffs / table)
    recon = _unblocks(idctn(quantised * table, axes=(-2, -1), norm="ortho"))
    out = ((recon[:rows, :cols] + 128) / 255 * span + lo).astype(np.float32)
    nonzero = int(np.count_nonzero(quantised))
    extras: dict[str, Any] = {"coefficient_ratio": quantised.size / max(nonzero, 1),
              "kept_fraction": nonzero / quantised.size}
    steps = [("quantised_coefficients", np.log1p(np.abs(_unblocks(quantised))).astype(np.float32))]
    return out, extras, steps


def haar_forward(a: np.ndarray, levels: int) -> np.ndarray:
    """Orthonormal 2-D Haar transform, Mallat layout (approximation top-left)."""
    out = a.astype(np.float64).copy()
    h, w = out.shape
    for _ in range(levels):
        block = out[:h, :w]
        lo = (block[:, 0::2] + block[:, 1::2]) / np.sqrt(2)
        hi = (block[:, 0::2] - block[:, 1::2]) / np.sqrt(2)
        rows = np.hstack([lo, hi])
        out[:h, :w] = np.vstack([(rows[0::2] + rows[1::2]) / np.sqrt(2),
                                 (rows[0::2] - rows[1::2]) / np.sqrt(2)])
        h, w = h // 2, w // 2
    return out


def haar_inverse(c: np.ndarray, levels: int) -> np.ndarray:
    out = c.copy()
    h, w = out.shape[0] >> (levels - 1), out.shape[1] >> (levels - 1)
    for _ in range(levels):
        block = out[:h, :w]
        top, bottom = block[: h // 2], block[h // 2 :]
        rows = np.empty_like(block)
        rows[0::2] = (top + bottom) / np.sqrt(2)
        rows[1::2] = (top - bottom) / np.sqrt(2)
        left, right = rows[:, : w // 2], rows[:, w // 2 :]
        block[:, 0::2] = (left + right) / np.sqrt(2)
        block[:, 1::2] = (left - right) / np.sqrt(2)
        h, w = h * 2, w * 2
    return out


def haar_wavelet(image: np.ndarray, levels: int, keep_pct: float
                 ) -> tuple[np.ndarray, dict[str, Any], list[tuple[str, np.ndarray]]]:
    """Multi-level Haar compression: keep the approximation band and the largest
    `keep_pct` % of detail coefficients (hard thresholding), then invert."""
    img = as_float(image)
    rows, cols = img.shape
    n = 1 << levels
    padded = np.pad(img, ((0, -rows % n), (0, -cols % n)), mode="edge")
    coeffs = haar_forward(padded, levels)
    ah, aw = padded.shape[0] >> levels, padded.shape[1] >> levels
    detail = np.ones_like(coeffs, dtype=bool)
    detail[:ah, :aw] = False
    magnitudes = np.abs(coeffs[detail])
    keep = int(round(magnitudes.size * np.clip(keep_pct, 0, 100) / 100))
    if keep < magnitudes.size:
        cut = np.partition(magnitudes, -keep)[-keep] if keep else np.inf
        coeffs[detail & (np.abs(coeffs) < cut)] = 0
    out = haar_inverse(coeffs, levels)[:rows, :cols].astype(np.float32)
    nonzero = int(np.count_nonzero(coeffs))
    extras: dict[str, Any] = {"coefficient_ratio": coeffs.size / max(nonzero, 1),
              "kept_fraction": nonzero / coeffs.size, "levels": levels}
    return out, extras, [("wavelet_coefficients", np.log1p(np.abs(coeffs)).astype(np.float32))]
