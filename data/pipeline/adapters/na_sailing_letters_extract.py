#!/usr/bin/env python3
"""
data/pipeline/adapters/na_sailing_letters_extract.py

Deterministic CLI extractor from pinned Nationaal Archief 2.22.24 EAD XML
excerpts and METS acquisition metadata into committed raw JSON source rows
(data/candidates/na_sailing_letters/source_rows.json) for clean CI and
candidate generation.
"""

import argparse
import json
import os
import sys
import xml.etree.ElementTree as ET
from typing import Any, Dict, List

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
DEFAULT_ACQ_DIR = os.path.join(REPO_ROOT, "data/source_acquisitions/na_2_22_24_sailing_letters")
DEFAULT_SELECTION_PATH = os.path.join(REPO_ROOT, "data/review/na_sailing_letters/extraction_selection.json")
DEFAULT_OUTPUT_PATH = os.path.join(REPO_ROOT, "data/candidates/na_sailing_letters/source_rows.json")


def _strip_ns(tag: str) -> str:
    return tag.split("}", 1)[-1]


def parse_ead_file(ead_path: str) -> Dict[str, Dict[str, Any]]:
    """Parse file-level <c level='file'> components from an EAD XML file."""
    tree = ET.parse(ead_path)
    root = tree.getroot()
    parsed: Dict[str, Dict[str, Any]] = {}

    for elem in root.iter():
        if _strip_ns(elem.tag) == "c" and elem.attrib.get("level") == "file":
            did = next((ch for ch in elem if _strip_ns(ch.tag) == "did"), None)
            if did is None:
                continue
            unitid = ""
            handle = ""
            unittitle = ""
            unitdate = ""
            mets_url = ""
            for ch in did:
                t = _strip_ns(ch.tag)
                if t == "unitid":
                    if ch.attrib.get("type") == "handle":
                        handle = (ch.text or "").strip()
                    elif not unitid:
                        unitid = (ch.text or "").strip()
                elif t == "unittitle":
                    unittitle = "".join(ch.itertext()).strip()
                elif t == "unitdate":
                    unitdate = (ch.attrib.get("normal") or ch.text or "").strip()
                elif t == "dao" and ch.attrib.get("role") == "METS":
                    mets_url = ch.attrib.get("href", "").strip()
            if unitid:
                parsed[unitid] = {
                    "unitid": unitid,
                    "persistent_handle": handle or None,
                    "unittitle": unittitle,
                    "unitdate": unitdate or None,
                    "mets_api_url": mets_url or None,
                }
    return parsed


def extract_rows(
    acq_dir: str = DEFAULT_ACQ_DIR,
    selection_path: str = DEFAULT_SELECTION_PATH,
    output_path: str = DEFAULT_OUTPUT_PATH,
    ead_xml_paths: List[str] | None = None,
) -> List[Dict[str, Any]]:
    meta_path = os.path.join(acq_dir, "metadata.json")
    if not os.path.exists(meta_path):
        raise FileNotFoundError(f"Acquisition metadata not found: {meta_path}")
    with open(meta_path, "r", encoding="utf-8") as f:
        meta = json.load(f)

    if ead_xml_paths is None:
        ead_xml_paths = []
        for key in (
            "local_ead_components_file",
            "local_packet14_ead_components_file",
            "local_packet29_ead_components_file",
        ):
            fname = meta.get(key)
            if fname:
                ead_xml_paths.append(os.path.join(acq_dir, fname))

    all_ead: Dict[str, Dict[str, Any]] = {}
    for ep in ead_xml_paths:
        if os.path.exists(ep):
            all_ead.update(parse_ead_file(ep))

    meta_by_uid = {c["unitid"]: c for c in meta.get("components", [])}

    with open(selection_path, "r", encoding="utf-8") as f:
        selection = json.load(f)
    target_ids = selection.get("unitids", [])

    extracted: List[Dict[str, Any]] = []
    for uid in target_ids:
        if uid not in all_ead:
            raise KeyError(f"Selected unitid '{uid}' not found in pinned EAD XML files.")
        row = dict(all_ead[uid])
        mcomp = meta_by_uid.get(uid, {})
        row["scan_count"] = mcomp.get("scan_count")
        row["rights_context"] = mcomp.get("rights_context")
        row["finding_aid_rights"] = meta.get("finding_aid_rights")
        row["archive_id"] = meta.get("archive_id", "2.22.24")
        row["holding_institution"] = meta.get("holding_institution", "Nationaal Archief, Den Haag")
        extracted.append(row)

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(extracted, f, indent=2, ensure_ascii=False)
        f.write("\n")

    print(f"Extracted {len(extracted)} rows from Nationaal Archief 2.22.24 EAD XML to {output_path}")
    return extracted


def main():
    parser = argparse.ArgumentParser(description="Extract selected Nationaal Archief 2.22.24 EAD components to JSON")
    parser.add_argument("--acq-dir", default=DEFAULT_ACQ_DIR)
    parser.add_argument("--selection", default=DEFAULT_SELECTION_PATH)
    parser.add_argument("--output", default=DEFAULT_OUTPUT_PATH)
    args = parser.parse_args()
    extract_rows(args.acq_dir, args.selection, args.output)


if __name__ == "__main__":
    main()
