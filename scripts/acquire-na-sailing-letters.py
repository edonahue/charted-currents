#!/usr/bin/env python3
"""
scripts/acquire-na-sailing-letters.py

Verifies archival metadata, EAD components, and METS digital object manifests from
Nationaal Archief, Den Haag:
Archive 2.22.24 (High Court of Admiralty: Prize Papers / Sailing Letters).

Covers all 13 pinned components (Packet 9 + Packet 14 + Packet 29):
- HCA 32-11.380, HCA 32-11.391 (Nostra Seniora Concepcion y St Joseph, 1666)
- HCA 32-8B.58 (Endeavour, 1674), HCA 32-9.46 (Nevis Adventure, 1672),
  HCA 32-10.13 (St Peter, 1664), HCA 32-8A.44 (Elizabeth, 1655),
  HCA 32-10.112 (Mary, 1665)
- HCA 32-10.192 (Inclination, 1665), HCA 32-12.417 (St Peter, Seville, 1666),
  HCA 32-9.74 (Mariana, 1673), HCA 32-9.116 (St Michael, 1674),
  HCA 32-1827.71 (Greyhound / Levrier, 1693), HCA 32-1827.8 (Aimable, 1695)

Note: Full facsimile document scans are subject to Nationaal Archief non-commercial
licensing restrictions and are accessed via official persistent handles; scans are
NEVER downloaded or hosted locally.

Usage:
  python3 scripts/acquire-na-sailing-letters.py               # Offline verification (default)
  python3 scripts/acquire-na-sailing-letters.py --verify-only # Explicit offline/CI verification
"""

import argparse
import hashlib
import json
import os
import sys
import xml.etree.ElementTree as ET

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ACQUISITION_DIR = os.path.join(REPO_ROOT, "data/source_acquisitions/na_2_22_24_sailing_letters")
METADATA_PATH = os.path.join(ACQUISITION_DIR, "metadata.json")

EXPECTED_COMPONENTS = {
    "HCA32-11.380": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-e115-094f-e053-09f0900ae341",
        "scan_count": 5,
        "title_keyword": "Seniora",
        "forbidden_keyword": "Seniiora",
    },
    "HCA32-11.391": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-e120-094f-e053-09f0900ae341",
        "scan_count": 7,
        "title_keyword": "Seniora",
        "forbidden_keyword": "Seniiora",
    },
    "HCA32-8B.58": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-e450-094f-e053-09f0900ae341",
        "scan_count": 7,
        "title_keyword": "Endeavour",
        "forbidden_keyword": "Seniiora",
    },
    "HCA32-9.46": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-df51-094f-e053-09f0900ae341",
        "scan_count": 3,
        "title_keyword": "Nevis Adventure",
        "forbidden_keyword": "Seniiora",
    },
    "HCA32-10.13": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-dfaa-094f-e053-09f0900ae341",
        "scan_count": 3,
        "title_keyword": "St Peter",
        "forbidden_keyword": "Seniiora",
    },
    "HCA32-8A.44": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-e3e3-094f-e053-09f0900ae341",
        "scan_count": 3,
        "title_keyword": "Elizabeth",
        "forbidden_keyword": "Seniiora",
    },
    "HCA32-10.112": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-e00d-094f-e053-09f0900ae341",
        "scan_count": 3,
        "title_keyword": "Mary",
        "forbidden_keyword": "Seniiora",
    },
    "HCA32-10.192": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-e05c-094f-e053-09f0900ae341",
        "scan_count": 4,
        "title_keyword": "Inclination",
        "forbidden_keyword": "Seniiora",
    },
    "HCA32-12.417": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-e144-094f-e053-09f0900ae341",
        "scan_count": 9,
        "title_keyword": "St Peter",
        "forbidden_keyword": "Seniiora",
    },
    "HCA32-9.74": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-df6d-094f-e053-09f0900ae341",
        "scan_count": 11,
        "title_keyword": "Mariana",
        "forbidden_keyword": "Seniiora",
    },
    "HCA32-9.116": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-df97-094f-e053-09f0900ae341",
        "scan_count": 9,
        "title_keyword": "St Michael",
        "forbidden_keyword": "Seniiora",
    },
    "HCA32-1827.71": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-e395-094f-e053-09f0900ae341",
        "scan_count": 5,
        "title_keyword": "Greyhound (Levrier)",
        "forbidden_keyword": "Seniiora",
    },
    "HCA32-1827.8": {
        "persistent_handle": "http://hdl.handle.net/10648/aa19a57e-e356-094f-e053-09f0900ae341",
        "scan_count": 7,
        "title_keyword": "Aimable",
        "forbidden_keyword": "Seniiora",
    },
}


def compute_sha256(filepath: str) -> str:
    h = hashlib.sha256()
    with open(filepath, "rb") as f:
        while chunk := f.read(65536):
            h.update(chunk)
    return h.hexdigest()


def verify_acquisition() -> bool:
    if not os.path.exists(METADATA_PATH):
        print(f"[FAIL] Metadata file not found: {METADATA_PATH}", file=sys.stderr)
        return False

    with open(METADATA_PATH, "r", encoding="utf-8") as f:
        meta = json.load(f)

    # 1. Archive level invariants
    assert meta.get("archive_id") == "2.22.24", "archive_id mismatch: expected '2.22.24'"
    assert "High Court of Admiralty" in meta.get("archive_title", ""), "archive_title mismatch"
    assert meta.get("holding_institution") == "Nationaal Archief, Den Haag", "holding_institution mismatch"
    assert meta.get("finding_aid_rights") == "http://creativecommons.org/publicdomain/zero/1.0/", "rights must be CC0"
    assert "niet-commercieel gebruik" in meta.get("scan_usage_restriction", ""), "scan_usage_restriction mismatch"

    # 2. Components invariants
    components = meta.get("components", [])
    assert len(components) == len(EXPECTED_COMPONENTS), (
        f"Expected {len(EXPECTED_COMPONENTS)} components, got {len(components)}"
    )

    for comp in components:
        unitid = comp.get("unitid")
        assert unitid in EXPECTED_COMPONENTS, f"Unexpected unitid: {unitid}"
        expected = EXPECTED_COMPONENTS[unitid]

        # Handle verification
        assert comp.get("persistent_handle") == expected["persistent_handle"], (
            f"Handle mismatch in {unitid}: {comp.get('persistent_handle')} != {expected['persistent_handle']}"
        )

        # Orthography check
        unittitle = comp.get("unittitle", "")
        assert expected["title_keyword"] in unittitle, f"Missing '{expected['title_keyword']}' in {unitid} title"
        assert expected["forbidden_keyword"] not in unittitle, f"Forbidden '{expected['forbidden_keyword']}' in {unitid} title"

        # Scan count check
        assert comp.get("scan_count") == expected["scan_count"], (
            f"Scan count mismatch in metadata for {unitid}: {comp.get('scan_count')} vs {expected['scan_count']}"
        )

        # Rights context check
        assert "non-commercial" in comp.get("rights_context", ""), f"Non-commercial rights missing in {unitid}"

        # METS file verification
        mets_file = os.path.join(ACQUISITION_DIR, comp.get("local_mets_file", ""))
        assert os.path.exists(mets_file), f"METS file missing: {mets_file}"

        actual_mets_sha = compute_sha256(mets_file)
        expected_mets_sha = comp.get("local_mets_sha256")
        assert actual_mets_sha == expected_mets_sha, f"METS SHA mismatch in {mets_file}"

        # Verify METS XML structure, physical scan count, and rights wrapper
        tree = ET.parse(mets_file)
        root = tree.getroot()
        rights_elem = root.find(".//{http://www.archivesportaleurope.net/Portal/profiles/rights/}RightsDeclarationMD")
        assert rights_elem is not None, f"apeMETSRights missing in {mets_file}"
        assert rights_elem.attrib.get("RIGHTSCATEGORY") == "PUBLIC DOMAIN", f"Rights not PUBLIC DOMAIN in {mets_file}"

        # Physical document scans are counted in structMap physSequence
        physical_scans = root.findall(".//{http://www.loc.gov/METS/}structMap[@TYPE='PHYSICAL']//{http://www.loc.gov/METS/}div[@ORDER]")
        assert len(physical_scans) == expected["scan_count"], (
            f"Physical scan count mismatch in METS {unitid}: {len(physical_scans)} vs {expected['scan_count']}"
        )

    # 3. EAD excerpt verification
    ead_file = os.path.join(ACQUISITION_DIR, meta.get("local_ead_components_file", ""))
    assert os.path.exists(ead_file), f"EAD file missing: {ead_file}"
    actual_ead_sha = compute_sha256(ead_file)
    expected_ead_sha = meta.get("local_ead_components_sha256")
    assert actual_ead_sha == expected_ead_sha, f"EAD SHA mismatch: {actual_ead_sha} vs {expected_ead_sha}"

    # EAD internal orthography check
    ead_tree = ET.parse(ead_file)
    ead_root = ead_tree.getroot()
    unittitles = [elem.text for elem in ead_root.findall(".//unittitle") if elem.text]
    assert any("Seniora" in t for t in unittitles), "Seniora missing from EAD component XML"
    assert not any("Seniiora" in t for t in unittitles), "Forbidden Seniiora found in EAD component XML"

    # Packet 14 EAD excerpt verification
    p14_ead_file = os.path.join(ACQUISITION_DIR, meta.get("local_packet14_ead_components_file", ""))
    assert os.path.exists(p14_ead_file), f"Packet 14 EAD file missing: {p14_ead_file}"
    assert compute_sha256(p14_ead_file) == meta.get("local_packet14_ead_components_sha256"), (
        "Packet 14 EAD SHA mismatch"
    )

    # Packet 29 EAD excerpt verification
    p29_ead_file = os.path.join(ACQUISITION_DIR, meta.get("local_packet29_ead_components_file", ""))
    assert os.path.exists(p29_ead_file), f"Packet 29 EAD file missing: {p29_ead_file}"
    assert compute_sha256(p29_ead_file) == meta.get("local_packet29_ead_components_sha256"), (
        "Packet 29 EAD SHA mismatch"
    )

    # Ensure zero scan images (.tif, .jpg, .png, .jp2, .webp) exist in acquisition dir
    forbidden_exts = (".tif", ".tiff", ".jpg", ".jpeg", ".png", ".jp2", ".webp")
    for fname in os.listdir(ACQUISITION_DIR):
        assert not fname.lower().endswith(forbidden_exts), (
            f"Forbidden hosted scan file found in acquisition dir: {fname}"
        )

    print(f"[PASS] Nationaal Archief 2.22.24 acquisition verified successfully:")
    print(f"       - Archive: {meta['archive_id']} ({meta['archive_title']})")
    print(f"       - Components: {', '.join(c['unitid'] for c in components)}")
    print(f"       - Physical scans: {', '.join(f'{c['unitid']} ({c['scan_count']} scans)' for c in components)}")
    print(f"       - Orthography: verified institutional 'Seniora' spelling across EAD & metadata")
    print(f"       - Rights: EAD CC0 metadata verified; non-commercial scans linked via handle (not hosted)")
    return True


def main():
    parser = argparse.ArgumentParser(
        description="Verify local Nationaal Archief 2.22.24 Prize Papers acquisition metadata and METS manifests (offline verification)."
    )
    parser.add_argument(
        "--verify-only",
        action="store_true",
        default=True,
        help="Perform offline verification of local acquisition metadata, METS manifests, and checksums (default).",
    )
    args = parser.parse_args()

    success = verify_acquisition()
    sys.exit(0 if success else 1)


if __name__ == "__main__":
    main()
