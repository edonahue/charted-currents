#!/usr/bin/env python3
"""
data/pipeline/adapters/na_sailing_letters_adapter.py

Data-driven Nationaal Archief 2.22.24 (High Court of Admiralty: Prize Papers /
Sailing Letters) source adapter for Charted Currents.

Transforms raw extracted CC0 EAD component rows into normalized candidate
occurrence envelopes:
- Splits compound semicolon-delimited multi-ship folder titles into independent
  candidate vessel occurrences without merging unrelated ships.
- Preserves raw Dutch finding-aid titles, raw ship names, raw origin descriptors,
  and raw master strings verbatim.
- Resolves recorded origin descriptors via PlaceAliasResolver
  (data/mapping/place_aliases.yml) without fabricating destinations or routes.
- Enforces honest inspection_state='metadata_only' for EAD/METS-only rows and
  preserves Nationaal Archief non-commercial scan boundaries (handle-only links).
"""

import json
import os
import re
import sys
from typing import Any, Dict, List, Optional

from data.pipeline.adapters.crespo_adapter import (
    DEFAULT_PLACE_ALIASES_PATH,
    PlaceAliasResolver,
    normalize_search_key,
)

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
DEFAULT_SOURCE_ROWS_PATH = os.path.join(REPO_ROOT, "data/candidates/na_sailing_letters/source_rows.json")

# Matches Dutch finding-aid ship clauses such as:
#   "Schip Endeavour van Barbados onder leiding van John Money"
#   "Schip Nostra Seniora Concepcion y St Joseph onder leiding van Antonio de Witte"
#   "Schip Nevis Merchant onder leiding van een onbekende kapitein"
SHIP_CLAUSE_RE = re.compile(
    r"^\s*Schip\s+(?P<vessel>.+?)(?:\s+van\s+(?P<origin>.+?))?(?:\s+onder\s+leiding\s+van\s+(?P<master>.+?))?\s*$",
    re.IGNORECASE,
)

UNKNOWN_MASTER_MARKERS = {"een onbekende kapitein", "onbekende kapitein", "onbekend"}


def parse_dutch_ship_clauses(unittitle: str) -> List[Dict[str, Optional[str]]]:
    """
    Split a raw Dutch finding-aid unittitle on semicolons and parse each 'Schip ...'
    clause into raw vessel_name, origin_raw, and master_raw fields.
    """
    clauses: List[Dict[str, Optional[str]]] = []
    for raw_part in str(unittitle or "").split(";"):
        part = raw_part.strip()
        if not part:
            continue
        m = SHIP_CLAUSE_RE.match(part)
        if not m:
            continue
        vessel = (m.group("vessel") or "").strip() or None
        origin = (m.group("origin") or "").strip() or None
        master = (m.group("master") or "").strip() or None
        if master and master.lower() in UNKNOWN_MASTER_MARKERS:
            master = None
        clauses.append({
            "raw_clause": part,
            "raw_vessel_name": vessel,
            "raw_origin_descriptor": origin,
            "raw_master_name": master,
        })
    return clauses


class NASailingLettersAdapter:
    """Transforms raw Nationaal Archief 2.22.24 EAD rows into candidate occurrence envelopes."""

    ADAPTER_ID = "na_2_22_24_sailing_letters"
    SOURCE_ID = "src_na_2_22_24_sailing_letters"
    UPSTREAM_ARCHIVE_ID = "src_tna_hca_32"

    @classmethod
    def transform_source_row(
        cls,
        row: Dict[str, Any],
        place_resolver: Optional[PlaceAliasResolver] = None,
    ) -> List[Dict[str, Any]]:
        """
        Convert a single raw EAD component row into one or more candidate occurrence
        envelopes (one per 'Schip ...' clause in compound folders).
        """
        unitid = row.get("unitid")
        if not unitid:
            raise ValueError("Source row missing required 'unitid' field.")

        resolver = place_resolver or PlaceAliasResolver(DEFAULT_PLACE_ALIASES_PATH)
        unittitle = str(row.get("unittitle") or "").strip()
        unitdate = str(row.get("unitdate") or "").strip()
        year_match = re.search(r"(\d{4})", unitdate)
        year = int(year_match.group(1)) if year_match else None

        clauses = parse_dutch_ship_clauses(unittitle)
        if not clauses:
            return []

        uid_slug = re.sub(r"[^a-z0-9]+", "_", unitid.lower()).strip("_")
        envelopes: List[Dict[str, Any]] = []

        for idx, clause in enumerate(clauses):
            suffix = "" if len(clauses) == 1 else f"_{idx + 1}"
            sr_id = f"sr_na_{uid_slug}"
            cand_id = f"occ_na_{uid_slug}{suffix}"
            raw_vessel = clause["raw_vessel_name"]
            raw_origin = clause["raw_origin_descriptor"]
            raw_master = clause["raw_master_name"]

            origin_place_id, origin_status = (
                resolver.resolve(raw_origin) if raw_origin else (None, "absent")
            )

            attestations = []
            if raw_vessel:
                attestations.append({
                    "raw_name": raw_vessel,
                    "evidence_layer": "archival_catalogue_metadata",
                    "language": "nl",
                    "attestation_relationship": "catalogue_title_variant",
                    "source_record_id": sr_id,
                    "normalized_search_key": normalize_search_key(raw_vessel),
                })

            envelopes.append({
                "candidate_id": cand_id,
                "adapter_id": cls.ADAPTER_ID,
                "source_id": cls.SOURCE_ID,
                "source_record_id": sr_id,
                "upstream_archive_source_id": cls.UPSTREAM_ARCHIVE_ID,
                "upstream_archive_reference": "TNA " + unitid.replace("HCA32-", "HCA 32/").replace(".", "/"),
                "inspection_state": "metadata_only",
                "rights_posture": "open_access_no_registration_required",
                "persistent_handle": row.get("persistent_handle"),
                "scan_count": row.get("scan_count"),
                "raw_record": {
                    "unitid": unitid,
                    "raw_unittitle": unittitle,
                    "raw_clause": clause["raw_clause"],
                    "raw_vessel_name": raw_vessel,
                    "raw_origin_descriptor": raw_origin,
                    "master_name": raw_master,
                    "recorded_year": unitdate or None,
                    "mets_api_url": row.get("mets_api_url"),
                },
                "name_attestations": attestations,
                "normalized_fields": {
                    "recorded_origin_place_id": origin_place_id,
                    "origin_resolution_status": origin_status,
                    "destination_place_id": None,
                    "recorded_year": year,
                    "recorded_master": raw_master,
                },
            })
        return envelopes

    @classmethod
    def load_and_transform_candidates(
        cls,
        source_rows_path: str = DEFAULT_SOURCE_ROWS_PATH,
        authority_path: str = DEFAULT_PLACE_ALIASES_PATH,
    ) -> List[Dict[str, Any]]:
        if not os.path.exists(source_rows_path):
            raise FileNotFoundError(f"NA source rows file not found: {source_rows_path}")
        resolver = PlaceAliasResolver(authority_path)
        with open(source_rows_path, "r", encoding="utf-8") as f:
            rows = json.load(f)
        out: List[Dict[str, Any]] = []
        for r in rows:
            out.extend(cls.transform_source_row(r, resolver))
        return out


def main():
    source_path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SOURCE_ROWS_PATH
    candidates = NASailingLettersAdapter.load_and_transform_candidates(source_path)
    print(json.dumps(candidates, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
