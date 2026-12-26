"""Frequency-domain filtering with the 2-D discrete Fourier transform."""

from __future__ import annotations

from typing import Literal

import numpy as np

from app.processing.common import as_float

Band = Literal["lowpass", "highpass", "bandpass"]


def radial_frequency(shape: tuple[int, int]) -> np.ndarray:
    """|f| of every centred DFT sample, as a fraction of the Nyquist frequency (0 … ≈1.41)."""
    fy = np.fft.fftshift(np.fft.fftfreq(shape[0])) * 2
    fx = np.fft.fftshift(np.fft.fftfreq(shape[1])) * 2
    return np.sqrt(fy[:, None] ** 2 + fx[None, :] ** 2)


def lowpass_response(d: np.ndarray, cutoff: float, order: int) -> np.ndarray:
    """H(f): ideal (order 0) or Butterworth 1 / (1 + (f/f₀)^2n) low-pass."""
    cutoff = max(cutoff, 1e-3)
    if order == 0:
        return (d <= cutoff).astype(np.float64)
    return 1.0 / (1.0 + (d / cutoff) ** (2 * order))


def transfer_function(shape: tuple[int, int], band: Band, low: float, high: float,
                      order: int) -> np.ndarray:
    d = radial_frequency(shape)
    if band == "lowpass":
        return lowpass_response(d, high, order)
    if band == "highpass":
        return 1.0 - lowpass_response(d, low, order)
    return lowpass_response(d, high, order) * (1.0 - lowpass_response(d, low, order))


def log_spectrum(spectrum: np.ndarray) -> np.ndarray:
    return np.log1p(np.abs(spectrum)).astype(np.float32)


def fft_filter(image: np.ndarray, band: Band, low: float, high: float,
               order: int) -> tuple[np.ndarray, list[tuple[str, np.ndarray]]]:
    """I' = F⁻¹{ H · F{I} }. Returns the image and the teaching steps
    (input spectrum, H, filtered spectrum)."""
    img = as_float(image)
    spectrum = np.fft.fftshift(np.fft.fft2(img))
    h = transfer_function(img.shape, band, low, high, order)
    filtered = spectrum * h
    out = np.real(np.fft.ifft2(np.fft.ifftshift(filtered))).astype(np.float32)
    steps = [
        ("spectrum", log_spectrum(spectrum)),
        ("transfer_function", h.astype(np.float32)),
        ("filtered_spectrum", log_spectrum(filtered)),
    ]
    return out, steps


def spectrum(image: np.ndarray) -> np.ndarray:
    """Centred log-magnitude spectrum log(1 + |F{I}|)."""
    return log_spectrum(np.fft.fftshift(np.fft.fft2(as_float(image))))
