#!/usr/bin/env python3
"""
scripts/acquire-imlm.py

Verifies the pinned UK Data Service ReShare 852135 (International Maritime Labour Market,
1650-1815) open-access CSV acquisition manifest and optional local raw CSV checksums.

In CI (where gitignored data/raw/imlm_ukda_852135/ is not checked in), --verify-only
validates the tracked acquisition manifest and committed derived fixture integrity.
When local raw CSVs are present, it also verifies exact byte sizes and SHA-256 checksums.
"""

import hashlib
import json
import os
import sys

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MANIFEST_PATH = os.path.join(REPO_ROOT, "data", "acquisition", "imlm_ukda_852135.json")
RAW_DIR = os.path.join(REPO_ROOT, "data", "raw", "imlm_ukda_852135")
FIXTURE_PATH = os.path.join(REPO_ROOT, "data", "candidates", "imlm", "source_rows.json")


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def verify() -> int:
    if not os.path.exists(MANIFEST_PATH):
        print(f"[FAIL] Missing acquisition manifest: {MANIFEST_PATH}", file=sys.stderr)
        return 1

    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    assert manifest.get("source_id") == "src_imlm_ukda_852135", "Unexpected source_id"
    assert manifest.get("doi") == "10.5255/UKDA-SN-852135", "Unexpected DOI"
    files = manifest.get("files", [])
    assert len(files) == 3, f"Expected 3 pinned files, found {len(files)}"

    local_verified = 0
    for entry in files:
        fname = entry["filename"]
        expected_sha = entry["sha256"]
        expected_size = entry["size_bytes"]
        local_path = os.path.join(RAW_DIR, fname)
        if os.path.exists(local_path):
            actual_size = os.path.getsize(local_path)
            actual_sha = sha256_file(local_path)
            if actual_size != expected_size or actual_sha != expected_sha:
                print(
                    f"[FAIL] Checksum/size mismatch for {fname}: "
                    f"size {actual_size} vs {expected_size}, sha256 {actual_sha} vs {expected_sha}",
                    file=sys.stderr,
                )
                return 1
            local_verified += 1

    if os.path.exists(FIXTURE_PATH):
        with open(FIXTURE_PATH, "r", encoding="utf-8") as f:
            fixture = json.load(f)
        if not isinstance(fixture, list) or len(fixture) == 0:
            print(f"[FAIL] Derived fixture is empty: {FIXTURE_PATH}", file=sys.stderr)
            return 1
        fixture_count = len(fixture)
    else:
        fixture_count = 0

    print("[PASS] IMLM UKDA 852135 acquisition verified successfully:")
    print(f"       - DOI: {manifest['doi']} ({manifest['official_catalog_url']})")
    print(f"       - Local raw CSVs checksum-verified: {local_verified} / {len(files)}")
    print(f"       - Committed derived fixture rows: {fixture_count}")
    return 0


if __name__ == "__main__":
    sys.exit(verify())
