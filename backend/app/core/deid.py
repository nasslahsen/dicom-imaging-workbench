"""Privacy guard for DICOM headers.

* `public_tags` lists a header for display with identifying values hidden.
* `find_identifiers` reports identifying values left in a file. Run as a script
  (`python -m app.core.deid`), it checks every series listed in data/manifest.json, or
  the folders given as arguments, and fails when any file leaks one.

Identifying data can hide in nested sequences, notably `OriginalAttributesSequence`,
where de-identification tools may keep the values they replaced, so every check
walks the full dataset recursively.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import pydicom
from pydicom.dataelem import DataElement
from pydicom.dataset import Dataset

# Attributes whose values are hidden from the UI and must be blank or pseudonymous
# in bundled samples (DICOM PS3.15 Annex E, basic profile, abridged).
IDENTIFYING_KEYWORDS = frozenset({
    "PatientName", "PatientID", "PatientBirthDate", "PatientBirthTime", "OtherPatientIDs",
    "OtherPatientNames", "OtherPatientIDsSequence", "PatientAddress", "PatientTelephoneNumbers",
    "PatientMotherBirthName", "MilitaryRank", "EthnicGroup", "PatientComments",
    "MedicalRecordLocator", "InstitutionName", "InstitutionAddress",
    "InstitutionalDepartmentName", "StationName", "DeviceSerialNumber", "AccessionNumber",
    "ReferringPhysicianName", "ReferringPhysicianAddress", "PerformingPhysicianName",
    "NameOfPhysiciansReadingStudy", "OperatorsName", "RequestingPhysician",
    "PhysiciansOfRecord", "OriginalAttributesSequence", "RequestAttributesSequence",
})

# Values a de-identification tool writes in place of a real one.
PLACEHOLDERS = frozenset({"", "anonymous", "anonymized", "removed", "removed by ctp"})


def _is_placeholder(value: str, pseudonyms: set[str]) -> bool:
    text = value.strip().strip("^").lower()
    return text in PLACEHOLDERS or value.strip() in pseudonyms


def find_identifiers(ds: Dataset) -> list[str]:
    """Identifying values left in `ds`, as 'Keyword=value' strings.

    The pseudonymous PatientID (and a PatientName equal to it) is allowed: that is how
    TCIA and IDC publish de-identified data.
    """
    pseudonyms = {str(ds.get("PatientID", "")).strip()} - {""}
    leaks: list[str] = []

    def visit(elem: DataElement) -> None:
        if elem.VR == "SQ":
            for item in elem.value:
                for child in item:
                    visit(child)
            return
        if elem.keyword == "PatientID":
            return
        value = str(elem.value) if elem.value is not None else ""
        if (elem.keyword in IDENTIFYING_KEYWORDS or elem.VR == "PN") and not _is_placeholder(
            value, pseudonyms
        ):
            leaks.append(f"{elem.keyword or elem.tag}={value[:40]}")

    for elem in ds:
        visit(elem)
    return leaks


def _display_value(elem: DataElement) -> str:
    if elem.VR == "SQ":
        return f"[{len(elem.value)} item(s)]"
    if elem.VR in ("OB", "OW", "OD", "OF", "OL", "OV", "UN"):
        return f"[{len(elem.value or b'')} bytes]"
    value: Any = elem.value
    if value is None:
        return ""
    if isinstance(value, (list, tuple, pydicom.multival.MultiValue)):
        return " \\ ".join(str(v) for v in value)
    return str(value)[:200]


def public_tags(ds: Dataset) -> list[dict[str, str | bool]]:
    """Top-level header elements for display; identifying values are replaced."""
    rows: list[dict[str, str | bool]] = []
    for elem in ds:
        if elem.tag.is_private or elem.tag == 0x7FE00010:
            continue
        hidden = elem.keyword in IDENTIFYING_KEYWORDS or elem.VR == "PN"
        rows.append({
            "tag": f"({elem.tag.group:04X},{elem.tag.element:04X})",
            "keyword": elem.keyword or "",
            "vr": elem.VR,
            "value": "" if hidden else _display_value(elem),
            "hidden": hidden,
        })
    return rows


def bundled_series() -> list[Path]:
    """Folders of the series listed in the sample manifest (never data/uploads/)."""
    from app.core.config import settings

    manifest = json.loads((settings.samples_dir / "manifest.json").read_text())
    return [settings.samples_dir / study_id for study_id in manifest]


def main(argv: list[str]) -> int:
    roots = [Path(a) for a in argv] or bundled_series()
    files = [p for root in roots for p in sorted(root.rglob("*.dcm"))]
    failures = 0
    for path in files:
        leaks = find_identifiers(pydicom.dcmread(path, stop_before_pixels=True))
        if leaks:
            failures += 1
            print(f"{path}: {', '.join(leaks)}")
    print(f"checked {len(files)} file(s): {failures} with identifying data")
    return 1 if failures or not files else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
