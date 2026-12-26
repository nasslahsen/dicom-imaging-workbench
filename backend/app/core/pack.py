"""One compact file per series, for the version of the app that runs in the browser.

A pack holds the DICOM headers followed by the pixels, each pixel stored as its difference
from the one on its left, with low and high bytes apart: noise and smooth tissue then
compress about a third better than in the DICOM files. Unpacking restores every value.
"""

from __future__ import annotations

import gzip
import io
import json
import struct
from collections.abc import Iterator, Sequence
from pathlib import Path

import numpy as np
import pydicom
from pydicom.dataset import Dataset
from pydicom.uid import ExplicitVRLittleEndian, generate_uid


def lighter(ds: Dataset, reduce: int = 1, step: int = 1) -> Dataset:
    """Average blocks of `reduce` × `reduce` pixels and round values to multiples of `step`."""
    if reduce == 1 and step == 1:
        return ds
    pixels = ds.pixel_array
    rows, cols = (n // reduce for n in pixels.shape)
    blocks = pixels[: rows * reduce, : cols * reduce].reshape(rows, reduce, cols, reduce)
    limits = np.iinfo(pixels.dtype)
    values = np.round(blocks.mean((1, 3)) / step) * step
    ds.PixelData = np.clip(values, limits.min, limits.max).astype(pixels.dtype).tobytes()
    ds.Rows, ds.Columns = rows, cols
    spacing = [float(s) for s in ds.get("PixelSpacing") or ds.get("ImagerPixelSpacing") or (1, 1)]
    if "ImagePositionPatient" in ds and "ImageOrientationPatient" in ds:
        x, y = np.array(ds.ImageOrientationPatient, float).reshape(2, 3)
        shift = (reduce - 1) / 2 * (x * spacing[1] + y * spacing[0])
        corner = np.array(ds.ImagePositionPatient, float) + shift
        ds.ImagePositionPatient = [f"{v:.6g}" for v in corner]
    for key in ("PixelSpacing", "ImagerPixelSpacing"):
        if ds.get(key):
            ds[key].value = [f"{float(s) * reduce:.6g}" for s in ds[key].value]
    ds.ImageType = ["DERIVED", *list(ds.get("ImageType") or ["", "SECONDARY"])[1:]]
    ds.SOPInstanceUID = generate_uid(entropy_srcs=[ds.SOPInstanceUID, str(reduce), str(step)])
    ds.file_meta.MediaStorageSOPInstanceUID = ds.SOPInstanceUID
    return ds


def pack(datasets: Sequence[Dataset]) -> bytes:
    headers, low, high, index = [], [], [], []
    for ds in datasets:
        pixels = ds.pixel_array
        if pixels.ndim != 2 or pixels.dtype.itemsize > 2:
            raise ValueError("only single images of 8 or 16-bit pixels can be packed")
        delta = np.diff(pixels.astype("<u2"), axis=1, prepend=np.uint16(0)).view("<i2")
        folded = ((delta << 1) ^ (delta >> 15)).astype("<u2")  # small whatever the sign
        low.append((folded & 255).astype(np.uint8).tobytes())
        high.append((folded >> 8).astype(np.uint8).tobytes())
        ds.file_meta.TransferSyntaxUID = ExplicitVRLittleEndian
        ds.PixelData = b""
        ds["PixelData"].VR = "OW"
        out = io.BytesIO()
        ds.save_as(out, enforce_file_format=True)
        headers.append(out.getvalue())
        index.append([len(headers[-1]), *pixels.shape, pixels.dtype.itemsize])
    head = json.dumps(index).encode()
    return gzip.compress(b"".join([struct.pack("<I", len(head)), head, *headers, *low, *high]), 9,
                         mtime=0)


def unpack(data: bytes) -> Iterator[bytes]:
    """The DICOM files of a pack; `data` may already be decompressed."""
    raw = memoryview(gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data)
    (size,) = struct.unpack("<I", raw[:4])
    index = json.loads(bytes(raw[4 : 4 + size]))
    header_at = 4 + size
    low_at = header_at + sum(n for n, *_ in index)
    high_at = low_at + sum(r * c for _, r, c, _ in index)
    for length, rows, cols, itemsize in index:
        count = rows * cols
        folded = np.frombuffer(raw, np.uint8, count, low_at).astype(np.uint16)
        folded |= np.frombuffer(raw, np.uint8, count, high_at).astype(np.uint16) << 8
        delta = (folded >> 1) ^ (~(folded & 1) + 1).astype(np.uint16)
        pixels = np.cumsum(delta.reshape(rows, cols), axis=1, dtype=np.uint16)
        values = pixels.astype(f"<u{itemsize}").tobytes()
        values += b"\0" * (len(values) % 2)
        header = bytes(raw[header_at : header_at + length])
        # The empty pixel element ends the header: its last four bytes are the length.
        yield header[:-4] + struct.pack("<I", len(values)) + values
        header_at, low_at, high_at = header_at + length, low_at + count, high_at + count


def read(folder: Path, reduce: int = 1, step: int = 1) -> list[Dataset]:
    return [lighter(pydicom.dcmread(p), reduce, step) for p in sorted(folder.glob("*.dcm"))]
